using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace NSP.Portfolio.Server;

// Mirror the persisted structured SVG v1 contract enforced by NspSvgImport.clean.
// Do not persist a page which the editor would refuse to reopen. This is not a
// generic SVG/XML renderer or a replacement for the browser's own validation.
internal static class StructuredSvgWritePolicy
{
    private static readonly HashSet<string> Common = new(StringComparer.Ordinal)
    { "fill","stroke","stroke-width","fill-opacity","stroke-opacity","opacity","fill-rule","stroke-linecap","stroke-linejoin","stroke-dasharray","stroke-dashoffset","transform" };
    private static readonly Dictionary<string,string[]> Geometry = new(StringComparer.Ordinal)
    {
        ["g"]=[],["path"]=["d"],["rect"]=["x","y","width","height","rx","ry"],
        ["circle"]=["cx","cy","r"],["ellipse"]=["cx","cy","rx","ry"],["line"]=["x1","y1","x2","y2"],
        ["polyline"]=["points"],["polygon"]=["points"]
    };
    private const string NumberPattern=@"[-+]?(?:[0-9]*\.[0-9]+|[0-9]+\.?[0-9]*)(?:[eE][-+]?[0-9]+)?";
    private static readonly Regex NumberSyntax=new(@"\A"+NumberPattern+@"\z",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex PaintSyntax=new(@"\A(?:none|transparent|black|white|red|green|blue|gray|grey|orange|yellow|purple|pink|brown|cyan|magenta|navy|teal|silver|maroon|lime|olive|aqua|fuchsia|#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([0-9.,%\s]+\))\z",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex Separators=new(@"[\s,]+",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex Transform=new(@"\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^()]*)\)\s*,?\s*",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex PathToken=new(@"[MmLlHhVvCcSsQqTtAaZz]|"+NumberPattern,RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex PathSeparators=new(@"\A[\s,]*\z",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static void Reject()=>throw new ArgumentException("Invalid structured SVG data.");
    private static bool Finite(double n)=>double.IsFinite(n)&&Math.Abs(n)<=1_000_000;
    private static double Number(string value)
    {
        value=value.Trim();
        if(!NumberSyntax.IsMatch(value)||!double.TryParse(value,NumberStyles.Float,CultureInfo.InvariantCulture,out var number)||!Finite(number))
            throw new ArgumentException("Invalid structured SVG number.");
        return number;
    }
    private static double JsonNumber(JsonElement value)
    {
        if(value.ValueKind!=JsonValueKind.Number||!value.TryGetDouble(out var number)||!Finite(number))
            throw new ArgumentException("Invalid structured SVG number.");
        return number;
    }
    private static JsonElement Property(JsonElement owner,string key,JsonValueKind kind)
    {
        if(owner.ValueKind!=JsonValueKind.Object||!owner.TryGetProperty(key,out var value)||value.ValueKind!=kind)
            throw new ArgumentException("Invalid structured SVG data.");
        return value;
    }
    private static void UniqueObject(JsonElement value)
    {
        if(value.ValueKind!=JsonValueKind.Object)Reject();
        var seen=new HashSet<string>(StringComparer.Ordinal);
        foreach(var field in value.EnumerateObject())if(!seen.Add(field.Name))Reject();
    }
    internal static void Validate(JsonElement visualObject)
    {
        if(!visualObject.TryGetProperty("svgData",out var svg))return;
        if(!visualObject.TryGetProperty("type",out var type)||type.ValueKind!=JsonValueKind.String||type.GetString()!="vectorPath")Reject();
        UniqueObject(svg);
        if(JsonNumber(Property(svg,"version",JsonValueKind.Number))!=1)Reject();
        var box=Property(svg,"viewBox",JsonValueKind.Array);
        if(box.GetArrayLength()!=4)Reject();
        var dimensions=box.EnumerateArray().Select(JsonNumber).ToArray();
        if(dimensions[2]<=0||dimensions[3]<=0)Reject();
        int count=0;
        foreach(var node in Property(svg,"nodes",JsonValueKind.Array).EnumerateArray())Node(node,0,ref count);
    }
    // Catalog and pinned definitions use the same normalized object shape.
    // Follow only known scene collections, never arbitrary user metadata.
    internal static void ValidateVisualObject(JsonElement visualObject)
    {
        if(visualObject.ValueKind!=JsonValueKind.Object)return;
        Validate(visualObject);
        StructuredImageWritePolicy.Validate(visualObject);
        if(visualObject.TryGetProperty("geCommonPin",out var pin))ValidatePin(pin);
    }
    private static void ValidatePin(JsonElement pin)
    {
        foreach(var definition in Items(pin,"definitions"))
            foreach(var item in Items(definition,"objects"))ValidateVisualObject(item);
    }
    private static IEnumerable<JsonElement> Items(JsonElement owner,string key)
        =>owner.ValueKind==JsonValueKind.Object&&owner.TryGetProperty(key,out var list)&&list.ValueKind==JsonValueKind.Array
            ?list.EnumerateArray().ToArray():[];
    private static void ValidateTemplates(JsonElement owner)
    {
        foreach(var template in Items(owner,"templates"))
            foreach(var item in Items(template,"objects"))ValidateVisualObject(item);
    }
    internal static void ValidateCatalogs(JsonElement project)
    {
        ValidateTemplates(project);
        if(project.TryGetProperty("globalTemplates",out var mirror))ValidateTemplates(mirror);
        foreach(var definition in Items(project,"customComponents"))
        {
            foreach(var item in Items(definition,"objects"))ValidateVisualObject(item);
            foreach(var revision in Items(definition,"geCommonRevisions"))
                if(revision.ValueKind==JsonValueKind.Object&&revision.TryGetProperty("pin",out var pin))ValidatePin(pin);
        }
    }
    private static void Node(JsonElement node,int depth,ref int count)
    {
        if(++count>2000||depth>32)Reject();
        UniqueObject(node);
        var tag=Property(node,"tag",JsonValueKind.String).GetString()!;
        if(!Geometry.TryGetValue(tag,out var geometry))throw new ArgumentException("Unsupported structured SVG element.");
        var attrs=Property(node,"attrs",JsonValueKind.Object);UniqueObject(attrs);
        foreach(var field in attrs.EnumerateObject())
        {
            if(!Common.Contains(field.Name)&&!geometry.Contains(field.Name,StringComparer.Ordinal))
                throw new ArgumentException("Unsupported structured SVG attribute.");
            // Normal editor writes canonical strings. Accept numeric JSON values
            // as well, matching the client's number coercion.
            var value=field.Value.ValueKind switch {JsonValueKind.String=>field.Value.GetString()!,JsonValueKind.Number=>field.Value.GetRawText(),_=>throw new ArgumentException("Invalid structured SVG attribute value.")};
            if(value.Length>1_000_000)Reject();
            Attribute(field.Name,value.Trim());
        }
        var children=Property(node,"children",JsonValueKind.Array);
        if(tag!="g"&&children.GetArrayLength()!=0)Reject();
        foreach(var child in children.EnumerateArray())Node(child,depth+1,ref count);
    }
    private static void Attribute(string key,string value)
    {
        switch(key)
        {
            case "d": Path(value);return;
            case "fill": case "stroke":
                if(!PaintSyntax.IsMatch(value))Reject();
                return;
            case "transform":
                for(int pos=0;pos<value.Length;)
                {
                    var m=Transform.Match(value,pos);
                    if(!m.Success||m.Index!=pos)Reject();
                    var parts=Separators.Split(m.Groups[2].Value.Trim());
                    foreach(var part in parts)Number(part);
                    int n=parts.Length;
                    bool allowed=m.Groups[1].Value switch
                    {"matrix"=>n==6,"translate" or "scale"=>n is 1 or 2,"rotate"=>n is 1 or 3,"skewX" or "skewY"=>n==1,_=>false};
                    if(!allowed)Reject();pos+=m.Length;
                }
                return;
            case "points": case "stroke-dasharray":
                if(key=="stroke-dasharray"&&value=="none")return;
                var values=Separators.Split(value);
                if(values.Length>20000||(key=="points"&&values.Length%2!=0))Reject();
                foreach(var part in values)Number(part);
                return;
            case "fill-rule": if(value is not ("evenodd" or "nonzero"))Reject();return;
            case "stroke-linecap": if(value is not ("butt" or "round" or "square"))Reject();return;
            case "stroke-linejoin": if(value is not ("miter" or "round" or "bevel"))Reject();return;
        }
        var nValue=Number(value);
        if((key is "opacity" or "fill-opacity" or "stroke-opacity")&&(nValue<0||nValue>1))Reject();
        if((key is "width" or "height" or "r" or "rx" or "ry" or "stroke-width")&&nValue<0)Reject();
    }
    // Same command/arity and finite coordinate checks as NSPIllustrator.path.
    private static void Path(string value)
    {
        if(value.Length==0||value.Length>200000||value[0] is not ('M' or 'm'))Reject();
        var tokens=PathToken.Matches(value);int last=0;
        foreach(Match token in tokens)
        {
            if(!PathSeparators.IsMatch(value[last..token.Index]))Reject();
            last=token.Index+token.Length;
        }
        if(!PathSeparators.IsMatch(value[last..]))Reject();
        bool Command(Match token)=>token.Length==1&&char.IsAsciiLetter(token.Value[0]);
        for(int i=0;i<tokens.Count;)
        {
            if(!Command(tokens[i]))Reject();
            var cmd=char.ToUpperInvariant(tokens[i++].Value[0]);
            int arity=cmd switch {'M' or 'L' or 'T'=>2,'H' or 'V'=>1,'C'=>6,'S' or 'Q'=>4,'A'=>7,'Z'=>0,_=>-1};
            if(arity<0)Reject();
            int groups=0;
            while(i<tokens.Count&&!Command(tokens[i]))
            {
                if(arity==0||i+arity>tokens.Count)Reject();
                for(int j=0;j<arity;j++)
                {
                    var token=tokens[i+j];if(Command(token))Reject();
                    if(cmd=='A'&&(j==3||j==4)&&token.Value is not ("0" or "1"))Reject();
                    Number(token.Value);
                }
                i+=arity;groups++;
            }
            if(arity>0&&groups==0)Reject();
        }
    }
}

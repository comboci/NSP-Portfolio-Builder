using System.Text.Json;
using System.Text.RegularExpressions;

namespace NSP.Portfolio.Server;

// The editor persists Image Tiles and image treatment as JSON strings. Reject
// their invalid structural forms before a write, rather than corrupting the
// next workspace startup. Existing valid payloads are not normalized or changed.
internal static class StructuredImageWritePolicy
{
    private static readonly string[] NumberFields=
    ["zoom","x","y","brightness","contrast","saturation","grayscale","sepia","blur","sharpen","radius","cropX","cropY","cropW","cropH","hueRotate"];
    private static readonly Regex IdSyntax=new(@"\A[A-Za-z0-9][A-Za-z0-9_.:-]*\z",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static readonly Regex StashSyntax=new(@"\A(?:[0-9]|1[01]):(?:[0-9]|1[01])\z",RegexOptions.CultureInvariant|RegexOptions.NonBacktracking);
    private static void Reject(string reason)=>throw new ArgumentException(reason);
    private static bool Null(JsonElement value)=>value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined;
    private static double Number(JsonElement value,string reason)
    {
        if(value.ValueKind!=JsonValueKind.Number||!value.TryGetDouble(out var number)||!double.IsFinite(number))
            throw new ArgumentException(reason);
        return number;
    }
    private static int Integer(JsonElement owner,string key,int min,int max)
    {
        if(!owner.TryGetProperty(key,out var value))throw new ArgumentException("Invalid Image Tiles grid.");
        var n=Number(value,"Invalid Image Tiles grid.");
        if(n<min||n>max||n!=Math.Truncate(n))throw new ArgumentException("Invalid Image Tiles grid.");
        return (int)n;
    }
    private static bool Text(JsonElement owner,string key,out string value)
    {
        value="";
        if(!owner.TryGetProperty(key,out var field)||Null(field))return false;
        if(field.ValueKind!=JsonValueKind.String)throw new ArgumentException("Invalid image metadata type.");
        value=field.GetString()!;
        return value.Length!=0;
    }
    private static void Object(JsonElement value)
    {
        if(value.ValueKind!=JsonValueKind.Object)Reject("Invalid image metadata structure.");
        var fields=new HashSet<string>(StringComparer.Ordinal);
        foreach(var p in value.EnumerateObject())if(!fields.Add(p.Name))Reject("Duplicate image metadata field.");
    }
    private static void Parse(string value,Action<JsonElement> validate)
    {
        try
        {
            using var document=JsonDocument.Parse(value,new JsonDocumentOptions{MaxDepth=256});
            Object(document.RootElement);
            validate(document.RootElement);
        }
        catch(JsonException){throw new ArgumentException("Invalid image metadata JSON.");}
    }
    internal static void Validate(JsonElement visualObject,bool allowTiles=true)
    {
        if(visualObject.ValueKind!=JsonValueKind.Object)return;
        if(Text(visualObject,"assetId",out var assetId)&&!IdSyntax.IsMatch(assetId))Reject("Invalid image asset identity.");
        if(Text(visualObject,"imageEdit",out var imageEdit))Parse(imageEdit,ImageEdit);
        if(Text(visualObject,"tilesJson",out var tiles))
        {
            if(!allowTiles)Reject("Nested Image Tiles are not allowed.");
            Parse(tiles,Tiles);
        }
    }
    private static void ImageEdit(JsonElement data)
    {
        foreach(var key in NumberFields)
            if(data.TryGetProperty(key,out var value)&&!Null(value))
            {
                var number=Number(value,"Invalid image edit number.");
                if(key=="hueRotate"&&(number< -180||number>180))Reject("Invalid image hue rotation.");
            }
        if(data.TryGetProperty("shape",out var shape)&&!Null(shape)&&
           (shape.ValueKind!=JsonValueKind.String||shape.GetString() is not ("rectangle" or "circle" or "ellipse" or "diamond" or "hexagon" or "custom")))
            Reject("Invalid image frame shape.");
        if(data.TryGetProperty("maskPoints",out var points)&&!Null(points))
        {
            if(points.ValueKind!=JsonValueKind.Array||points.GetArrayLength() is <3 or >24)Reject("Invalid image mask vertices.");
            foreach(var point in points.EnumerateArray())
            {
                if(point.ValueKind!=JsonValueKind.Array||point.GetArrayLength()!=2)Reject("Invalid image mask vertices.");
                foreach(var coordinate in point.EnumerateArray())
                {
                    var n=Number(coordinate,"Invalid image mask vertices.");
                    if(n<0||n>100)Reject("Invalid image mask vertices.");
                }
            }
        }
        // The editor deliberately normalizes or removes an invalid optional
        // image gradient. Do not introduce stricter behavior for that field.
    }
    private static void Tiles(JsonElement data)
    {
        var rows=Integer(data,"rows",1,12);var cols=Integer(data,"cols",1,12);
        if(!data.TryGetProperty("cells",out var cells)||cells.ValueKind!=JsonValueKind.Array||cells.GetArrayLength()>144)
            Reject("Invalid Image Tiles grid.");
        if(data.TryGetProperty("gap",out var gap)&&!Null(gap))Number(gap,"Invalid Image Tiles gap.");
        if(data.TryGetProperty("count",out var count)&&!Null(count))
        {
            var n=Number(count,"Invalid Image Tiles count.");
            if(n<1||n>rows*cols||n!=Math.Truncate(n))Reject("Invalid Image Tiles count.");
        }
        foreach(var cell in cells.EnumerateArray())Cell(cell);
        if(data.TryGetProperty("stash",out var stash)&&!Null(stash))
        {
            Object(stash);
            foreach(var item in stash.EnumerateObject())
            {
                if(!StashSyntax.IsMatch(item.Name))Reject("Invalid hidden Image Tiles coordinate.");
                Cell(item.Value);
            }
        }
    }
    private static void Cell(JsonElement cell)
    {
        if(Null(cell))return;
        if(cell.ValueKind==JsonValueKind.String)
        {
            var value=cell.GetString()!;
            if(value.Length!=0&&!IdSyntax.IsMatch(value))Reject("Invalid Image Tiles asset identity.");
            return;
        }
        Object(cell);
        Validate(cell,allowTiles:false);
        StructuredSvgWritePolicy.Validate(cell);
    }
}

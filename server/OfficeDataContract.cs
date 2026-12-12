using System.Globalization;
using System.Text.Json;

namespace NSP.Portfolio.Server;

internal static class OfficeDataContract
{
    internal static void Object(JsonElement value)
    {
        if(value.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("Invalid Office object.");
        var keys=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach(var p in value.EnumerateObject())
            if(!keys.Add(p.Name))throw new InvalidDataException("Duplicate Office response field.");
    }
    internal static string? Text(JsonElement row,string name,int limit=300)
    {
        if(!row.TryGetProperty(name,out var v)||v.ValueKind==JsonValueKind.Null)return null;
        if(v.ValueKind!=JsonValueKind.String||v.GetString() is not string text||text.Length>limit)
            throw new InvalidDataException("Invalid Office text field: "+name);
        return text;
    }
    internal static long? Integer(JsonElement row,string name,long min,long max,bool required=false)
    {
        if(!row.TryGetProperty(name,out var value)||value.ValueKind==JsonValueKind.Null)
        {
            if(required)throw new InvalidDataException("Missing Office integer: "+name);
            return null;
        }
        if(value.ValueKind!=JsonValueKind.Number||!value.TryGetInt64(out var n)||n<min||n>max)
            throw new InvalidDataException("Invalid Office integer: "+name);
        return n;
    }
    internal static double? Coordinate(JsonElement row,string name,double limit)
    {
        if(!row.TryGetProperty(name,out var v)||v.ValueKind==JsonValueKind.Null)return null;
        if(v.ValueKind!=JsonValueKind.Number||!v.TryGetDouble(out var n)||!double.IsFinite(n)||Math.Abs(n)>limit)
            throw new InvalidDataException("Invalid Office coordinate.");
        return n;
    }
    internal static (double? Latitude,double? Longitude) Coordinates(JsonElement row)
    {
        var lat=Coordinate(row,"latitude",90);var lon=Coordinate(row,"longitude",180);
        if(lat.HasValue!=lon.HasValue)throw new InvalidDataException("Incomplete Office coordinates.");
        return(lat,lon);
    }
    internal static string[]? Systems(JsonElement row)
    {
        if(!row.TryGetProperty("systemNames",out var value)||value.ValueKind==JsonValueKind.Null)return null;
        if(value.ValueKind!=JsonValueKind.Array||value.GetArrayLength()>100||
           value.EnumerateArray().Any(v=>v.ValueKind!=JsonValueKind.String||v.GetString()!.Length>300))
            throw new InvalidDataException("Invalid Office system list.");
        return value.EnumerateArray().Select(v=>v.GetString()!).ToArray();
    }
    internal static string? Timestamp(JsonElement row)
    {
        var value=Text(row,"lastModified",64);
        if(value is not null&&!DateTimeOffset.TryParse(value,CultureInfo.InvariantCulture,DateTimeStyles.None,out _))
            throw new InvalidDataException("Invalid Office modification date.");
        return value;
    }
    internal static string? Identifier(JsonElement row,string name,bool required=false)
    {
        // Upstream emits JSON Int64. Never convert through a JS double.
        var value=Integer(row,name,1,long.MaxValue,required);
        return value?.ToString(CultureInfo.InvariantCulture);
    }
}

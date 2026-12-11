using System.Text.Json;

namespace NSP.Portfolio.Server;

// Read-only adapter for the existing NSPOffice PortfolioController contract.
// Configuration stays on the server. No database or caller-supplied URL is used.
internal sealed class HotelResumeSource(OfficeConnection connection)
{
    internal sealed record SourceImage(string Role,string FileId,string Name,string ContentType,long SizeBytes,int Width,int Height);
    internal sealed record SourceImageBytes(byte[] Bytes,string ContentType);
    private static void RequireSource(OfficeConnection.Session session,string? expected)
    {
        session.RequireSource(expected);
    }
    private Task<JsonDocument> Read(string relative,CancellationToken ct,string? expectedSource=null)=>connection.Run(s=>{
        RequireSource(s,expectedSource);
        return s.Json(relative,HttpMethod.Get,null,ct);
    },ct);
    private static JsonElement? Field(JsonElement row,string key)
    {if(row.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("Invalid source record.");foreach(var p in row.EnumerateObject())if(p.Name.Equals(key,StringComparison.OrdinalIgnoreCase))return p.Value;return null;}
    private static string? Text(JsonElement row,string key)
    {var v=Field(row,key);return v?.ValueKind is JsonValueKind.String? v.Value.GetString():v?.ValueKind is JsonValueKind.Number?v.Value.GetRawText():null;}
    private static double? Number(JsonElement row,string key)
    {var v=Field(row,key);return v is {ValueKind:JsonValueKind.Number} n&&n.TryGetDouble(out var d)&&double.IsFinite(d)?d:null;}
    public async Task<object> Profiles(CancellationToken ct,string? expectedSource=null)
    {
        using var doc=await Read("api/v1/portfolio/profiles",ct,expectedSource);
        if(doc.RootElement.ValueKind!=JsonValueKind.Array||doc.RootElement.GetArrayLength()>1000)throw new InvalidDataException("Invalid profiles response.");
        return doc.RootElement.EnumerateArray().Select(p=>new{id=Text(p,"id"),name=Text(p,"name")}).ToArray();
    }
    public async Task<SourceImage[]> Images(long profileId,long projectId,CancellationToken ct,string? expectedSource=null)
    {
        using(var membership=await Read("api/v1/portfolio/projects?profileId="+profileId.ToString(System.Globalization.CultureInfo.InvariantCulture),ct,expectedSource))
        {
            if(membership.RootElement.ValueKind!=JsonValueKind.Array||membership.RootElement.GetArrayLength()>2000||
                !membership.RootElement.EnumerateArray().Any(r=>Text(r,"id")==projectId.ToString(System.Globalization.CultureInfo.InvariantCulture)))
                throw new InvalidDataException("Project is not in this resume profile.");
        }
        return await ProjectImages(projectId,ct,expectedSource);
    }
    public async Task<SourceImage[]> ProjectImages(long projectId,CancellationToken ct,string? expectedSource=null)
    {
        if(projectId<=0)throw new ArgumentException("Invalid project.");
        using var doc=await Read($"api/v1/projects/{projectId}/images",ct,expectedSource);
        var items=Field(doc.RootElement,"items");
        if(items is not {ValueKind:JsonValueKind.Array} rows||rows.GetArrayLength()>4)throw new InvalidDataException("Invalid project image roles.");
        var result=new List<SourceImage>();var roles=new HashSet<string>(StringComparer.Ordinal);
        foreach(var row in rows.EnumerateArray())
        {
            var role=Text(row,"role")?.ToLowerInvariant();var fileId=Text(row,"managedFileId");var mime=Text(row,"contentType");
            var width=Number(row,"width");var height=Number(row,"height");var size=Number(row,"sizeBytes");
            if(role is not ("large" or "small" or "square" or "rectangle")||!roles.Add(role)||
               !long.TryParse(fileId,out var id)||id<=0||mime is not ("image/jpeg" or "image/png" or "image/webp")||
               width is null||height is null||width<1||height<1||width>12000||height>12000||width*height>24000000||
               width!=Math.Truncate(width.Value)||height!=Math.Truncate(height.Value)||size is null||size<=0||size>10*1024*1024||size!=Math.Truncate(size.Value))
                throw new InvalidDataException("Invalid project image metadata.");
            result.Add(new(role,fileId!,Text(row,"name")??fileId!,mime!, (long)size.Value,(int)width.Value,(int)height.Value));
        }
        return result.ToArray();
    }
    public async Task<SourceImageBytes> Image(long profileId,long projectId,long fileId,CancellationToken ct,string? expectedSource=null)
    {
        var image=(await Images(profileId,projectId,ct,expectedSource)).FirstOrDefault(i=>i.FileId==fileId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        return await AssignedImage(projectId,fileId,image,ct,expectedSource);
    }
    public async Task<SourceImageBytes> ProjectImage(long projectId,long fileId,CancellationToken ct,string? expectedSource=null)
    {
        var image=(await ProjectImages(projectId,ct,expectedSource)).FirstOrDefault(i=>i.FileId==fileId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        return await AssignedImage(projectId,fileId,image,ct,expectedSource);
    }
    private async Task<SourceImageBytes> AssignedImage(long projectId,long fileId,SourceImage? image,CancellationToken ct,string? expectedSource=null)
    {
        if(image is null||projectId<=0||fileId<=0)throw new InvalidDataException("Image is not assigned to a project role.");
        var response=await connection.Run(s=>{
            RequireSource(s,expectedSource);
            return s.Image($"api/v1/projects/{projectId}/images/files/{fileId}",ct);
        },ct);
        if(response.ContentType!=image.ContentType||response.Bytes.LongLength!=image.SizeBytes)
            throw new InvalidDataException("Project image size or type changed.");
        return new(response.Bytes,image.ContentType);
    }
    public Task<object> Load(long profileId,CancellationToken ct,string? expectedSource=null)=>connection.Run<object>(async s=>
    {
        s.RequireSource(expectedSource);
        using var doc=await s.Json("api/v1/portfolio/projects?profileId="+profileId.ToString(System.Globalization.CultureInfo.InvariantCulture),HttpMethod.Get,null,ct);
        if(doc.RootElement.ValueKind!=JsonValueKind.Array||doc.RootElement.GetArrayLength()>2000)throw new InvalidDataException("Invalid projects response.");
        var records=doc.RootElement.EnumerateArray().Select(r=>new{
            recordId=Text(r,"id"),projectId=Text(r,"id"),hotelId=Text(r,"hotelId"),
            // Existing fields are not claimed to be bilingual. The generic display
            // names are preserved separately; unavailable translations stay null.
            hotelName=Text(r,"propertyName"),hotelNameFa=Text(r,"hotelNameFa"),hotelNameEn=Text(r,"hotelNameEn"),
            projectName=Text(r,"projectName"),cityFa=Text(r,"city"),cityEn=Text(r,"cityEn"),
            provinceFa=Text(r,"province"),provinceEn=Text(r,"provinceEn"),countryCode=Text(r,"countryCode")?.ToUpperInvariant(),country=Text(r,"country"),countryFa=Text(r,"countryFa"),countryEn=Text(r,"countryEn"),
            latitude=Number(r,"latitude"),longitude=Number(r,"longitude"),
            stars=Number(r,"hotelStars"),projectYear=Number(r,"portfolioYear"),
            implementedSystems=Field(r,"systemNames")?.Clone(),
            description=Text(r,"description"),resumeText=Text(r,"resumeText"),lastModified=Text(r,"lastModified"),
            hotelImages=Field(r,"hotelImages")?.Clone(),logo=Field(r,"logo")?.Clone()
        }).ToArray();
        return new{schemaVersion=1,source=new{provider="NSPOffice",profileId=profileId.ToString(System.Globalization.CultureInfo.InvariantCulture),kind="legacy",connectionId=s.SourceId},loadedAt=DateTimeOffset.UtcNow.ToString("O"),records};
    },ct);
}

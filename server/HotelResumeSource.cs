using System.Net.Http.Headers;
using System.Text.Json;

namespace NSP.Portfolio.Server;

// Read-only adapter for the existing NSPOffice PortfolioController contract.
// Configuration stays on the server. No database or caller-supplied URL is used.
internal sealed class HotelResumeSource(HttpClient client, IConfiguration config)
{
    internal sealed record SourceImage(string Role,string FileId,string Name,string ContentType,long SizeBytes,int Width,int Height);
    internal sealed record SourceImageBytes(byte[] Bytes,string ContentType);
    private Uri BaseUri()
    {
        var value=config["Portfolio:HotelSource:BaseUrl"];
        if(!Uri.TryCreate(value,UriKind.Absolute,out var uri)||
            uri.Scheme is not ("http" or "https")||!string.IsNullOrEmpty(uri.UserInfo)||
            !string.IsNullOrEmpty(uri.Query)||!string.IsNullOrEmpty(uri.Fragment))
            throw new InvalidOperationException("HOTEL_SOURCE_NOT_CONFIGURED");
        return new Uri(uri.AbsoluteUri.TrimEnd('/')+"/");
    }
    private async Task<JsonDocument> Read(string relative,CancellationToken ct)
    {
        using var request=new HttpRequestMessage(HttpMethod.Get,new Uri(BaseUri(),relative));
        var token=config["Portfolio:HotelSource:BearerToken"];
        if(!string.IsNullOrWhiteSpace(token))request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
        using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,ct);
        response.EnsureSuccessStatusCode();
        await using var stream=await response.Content.ReadAsStreamAsync(ct);
        using var buffer=new MemoryStream();var bytes=new byte[16384];int count;
        while((count=await stream.ReadAsync(bytes,ct))>0)
        {if(buffer.Length+count>4*1024*1024)throw new InvalidDataException("Hotel source response too large.");await buffer.WriteAsync(bytes.AsMemory(0,count),ct);}
        buffer.Position=0;return await JsonDocument.ParseAsync(buffer,cancellationToken:ct);
    }
    private static JsonElement? Field(JsonElement row,string key)
    {if(row.ValueKind!=JsonValueKind.Object)throw new InvalidDataException("Invalid source record.");foreach(var p in row.EnumerateObject())if(p.Name.Equals(key,StringComparison.OrdinalIgnoreCase))return p.Value;return null;}
    private static string? Text(JsonElement row,string key)
    {var v=Field(row,key);return v?.ValueKind is JsonValueKind.String? v.Value.GetString():v?.ValueKind is JsonValueKind.Number?v.Value.GetRawText():null;}
    private static double? Number(JsonElement row,string key)
    {var v=Field(row,key);return v is {ValueKind:JsonValueKind.Number} n&&n.TryGetDouble(out var d)&&double.IsFinite(d)?d:null;}
    public async Task<object> Profiles(CancellationToken ct)
    {
        using var doc=await Read("api/v1/portfolio/profiles",ct);
        if(doc.RootElement.ValueKind!=JsonValueKind.Array||doc.RootElement.GetArrayLength()>1000)throw new InvalidDataException("Invalid profiles response.");
        return doc.RootElement.EnumerateArray().Select(p=>new{id=Text(p,"id"),name=Text(p,"name")}).ToArray();
    }
    public async Task<SourceImage[]> Images(long profileId,long projectId,CancellationToken ct)
    {
        using(var membership=await Read("api/v1/portfolio/projects?profileId="+profileId.ToString(System.Globalization.CultureInfo.InvariantCulture),ct))
        {
            if(membership.RootElement.ValueKind!=JsonValueKind.Array||membership.RootElement.GetArrayLength()>2000||
                !membership.RootElement.EnumerateArray().Any(r=>Text(r,"id")==projectId.ToString(System.Globalization.CultureInfo.InvariantCulture)))
                throw new InvalidDataException("Project is not in this resume profile.");
        }
        using var doc=await Read($"api/v1/projects/{projectId}/images",ct);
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
    public async Task<SourceImageBytes> Image(long profileId,long projectId,long fileId,CancellationToken ct)
    {
        var image=(await Images(profileId,projectId,ct)).SingleOrDefault(i=>i.FileId==fileId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if(image is null)throw new InvalidDataException("Image is not assigned to a resume project role.");
        using var request=new HttpRequestMessage(HttpMethod.Get,new Uri(BaseUri(),$"api/v1/projects/{projectId}/images/files/{fileId}"));
        var token=config["Portfolio:HotelSource:BearerToken"];
        if(!string.IsNullOrWhiteSpace(token))request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
        using var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,ct);response.EnsureSuccessStatusCode();
        var mime=response.Content.Headers.ContentType?.MediaType;
        if(mime!=image.ContentType)throw new InvalidDataException("Project image type changed.");
        await using var input=await response.Content.ReadAsStreamAsync(ct);using var output=new MemoryStream();var buffer=new byte[16384];int count;
        while((count=await input.ReadAsync(buffer,ct))>0){if(output.Length+count>10*1024*1024)throw new InvalidDataException("Project image too large.");await output.WriteAsync(buffer.AsMemory(0,count),ct);}
        if(output.Length!=image.SizeBytes)throw new InvalidDataException("Project image size changed.");
        return new(output.ToArray(),mime!);
    }
    public async Task<object> Load(long profileId,CancellationToken ct)
    {
        using var doc=await Read("api/v1/portfolio/projects?profileId="+profileId.ToString(System.Globalization.CultureInfo.InvariantCulture),ct);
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
        return new{schemaVersion=1,source=new{provider="NSPOffice",profileId=profileId.ToString(System.Globalization.CultureInfo.InvariantCulture)},loadedAt=DateTimeOffset.UtcNow.ToString("O"),records};
    }
}

using System.Globalization;
using System.Text.Json;

namespace NSP.Portfolio.Server;

// Read-only adapter for the pinned Office v1 PortfolioController contract.
// A multi-step image operation uses one bounded, source-pinned Office session.
internal sealed class HotelResumeSource(OfficeConnection connection)
{
    internal sealed record SourceImage(string Role,string FileId,string Name,string ContentType,long SizeBytes,int Width,int Height);
    internal sealed record SourceImageBytes(byte[] Bytes,string ContentType);
    private sealed record SourceProfile(string id,string name);
    private static string Key(long id)
    {
        if(id<=0)throw new ArgumentException("Invalid Office identifier.");
        return id.ToString(CultureInfo.InvariantCulture);
    }
    private static string? LegacyId(JsonElement row,string field,bool required=false)
    {
        if(!row.TryGetProperty(field,out var value)||value.ValueKind==JsonValueKind.Null)
        {
            if(required)throw new InvalidDataException("Missing Office identifier.");
            return null;
        }
        // Old resume responses may carry IDs as decimal strings.
        long id;
        if(value.ValueKind==JsonValueKind.Number&&value.TryGetInt64(out id)&&id>0||
           value.ValueKind==JsonValueKind.String&&long.TryParse(value.GetString(),NumberStyles.None,CultureInfo.InvariantCulture,out id)&&id>0)
            return Key(id);
        throw new InvalidDataException("Invalid Office identifier.");
    }
    private static async Task<SourceProfile[]> ReadProfiles(OfficeConnection.Session session,CancellationToken ct)
    {
        using var doc=await session.Json("api/v1/portfolio/profiles",HttpMethod.Get,null,ct);
        if(doc.RootElement.ValueKind!=JsonValueKind.Array||doc.RootElement.GetArrayLength()>1000)
            throw new InvalidDataException("Invalid profiles response.");
        var ids=new HashSet<string>(StringComparer.Ordinal);
        return doc.RootElement.EnumerateArray().Select(p=>{
            OfficeDataContract.Object(p);
            var id=LegacyId(p,"id",true)!;var name=OfficeDataContract.Text(p,"name");
            if(!ids.Add(id)||string.IsNullOrWhiteSpace(name))throw new InvalidDataException("Invalid or duplicate resume profile.");
            return new SourceProfile(id,name);
        }).ToArray();
    }
    public Task<object> Profiles(CancellationToken ct,string? expectedSource=null)
        =>connection.Run<object>(async (s,token)=>await ReadProfiles(s,token),ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(60));

    private static async Task<JsonDocument> ReadProjects(OfficeConnection.Session s,long profileId,CancellationToken ct)
    {
        var doc=await s.Json("api/v1/portfolio/projects?profileId="+Key(profileId),HttpMethod.Get,null,ct);
        try
        {
            if(doc.RootElement.ValueKind!=JsonValueKind.Array||doc.RootElement.GetArrayLength()>2000)
                throw new InvalidDataException("Invalid projects response.");
            var ids=new HashSet<string>(StringComparer.Ordinal);
            foreach(var row in doc.RootElement.EnumerateArray())
            {
                OfficeDataContract.Object(row);
                if(!ids.Add(LegacyId(row,"id",true)!))throw new InvalidDataException("Duplicate resume project ID.");
            }
            return doc;
        }
        catch{doc.Dispose();throw;}
    }
    private static async Task RequireMembership(OfficeConnection.Session s,long profileId,long projectId,CancellationToken ct)
    {
        var project=Key(projectId);
        using var doc=await ReadProjects(s,profileId,ct);
        if(!doc.RootElement.EnumerateArray().Any(r=>LegacyId(r,"id",true)==project))
            throw new InvalidDataException("Project is not in this resume profile.");
    }
    private static async Task<SourceImage[]> ReadImages(OfficeConnection.Session s,long projectId,CancellationToken ct)
    {
        using var doc=await s.Json("api/v1/projects/"+Key(projectId)+"/images",HttpMethod.Get,null,ct);
        OfficeDataContract.Object(doc.RootElement);
        if(!doc.RootElement.TryGetProperty("items",out var rows)||rows.ValueKind!=JsonValueKind.Array||rows.GetArrayLength()>4)
            throw new InvalidDataException("Invalid project image roles.");
        var result=new List<SourceImage>();var roles=new HashSet<string>(StringComparer.Ordinal);
        foreach(var row in rows.EnumerateArray())
        {
            OfficeDataContract.Object(row);
            var role=OfficeDataContract.Text(row,"role",16)?.ToLowerInvariant();
            var fileId=LegacyId(row,"managedFileId",true)!;
            var mime=OfficeDataContract.Text(row,"contentType",40);
            var width=OfficeDataContract.Integer(row,"width",1,12000,true)!.Value;
            var height=OfficeDataContract.Integer(row,"height",1,12000,true)!.Value;
            var size=OfficeDataContract.Integer(row,"sizeBytes",1,10*1024*1024,true)!.Value;
            if(role is not ("large" or "small" or "square" or "rectangle")||!roles.Add(role)||
               mime is not ("image/jpeg" or "image/png" or "image/webp")||width*height>24000000)
                throw new InvalidDataException("Invalid project image metadata.");
            result.Add(new(role,fileId,OfficeDataContract.Text(row,"name",500)??fileId,mime,size,(int)width,(int)height));
        }
        return result.ToArray();
    }
    public Task<SourceImage[]> Images(long profileId,long projectId,CancellationToken ct,string? expectedSource=null)
        =>connection.Run(async (s,token)=>{
            await RequireMembership(s,profileId,projectId,token);
            return await ReadImages(s,projectId,token);
        },ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(60));
    public Task<SourceImage[]> ProjectImages(long projectId,CancellationToken ct,string? expectedSource=null)
        =>connection.Run((s,token)=>ReadImages(s,projectId,token),ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(60));
    public Task<SourceImageBytes> Image(long profileId,long projectId,long fileId,CancellationToken ct,string? expectedSource=null)
        =>connection.Run(async (s,token)=>{
            await RequireMembership(s,profileId,projectId,token);
            var image=await AssignedImage(s,projectId,fileId,token);
            // Upstream membership may change during an image transfer.
            await RequireMembership(s,profileId,projectId,token);
            return image;
        },ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(90));
    public Task<SourceImageBytes> ProjectImage(long projectId,long fileId,CancellationToken ct,string? expectedSource=null)
        =>connection.Run((s,token)=>AssignedImage(s,projectId,fileId,token),ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(60));
    internal static bool ImageSignature(string type,byte[] bytes)
    {
        ReadOnlySpan<byte> b=bytes;
        return type switch
        {
            "image/png"=>b.Length>=8&&b[..8].SequenceEqual(new byte[]{137,80,78,71,13,10,26,10}),
            "image/jpeg"=>b.Length>=3&&b[0]==255&&b[1]==216&&b[2]==255,
            "image/webp"=>b.Length>=12&&b[..4].SequenceEqual("RIFF"u8)&&b.Slice(8,4).SequenceEqual("WEBP"u8),
            _=>false
        };
    }
    private static async Task<SourceImageBytes> AssignedImage(OfficeConnection.Session s,long projectId,long fileId,CancellationToken ct)
    {
        string id=Key(fileId);
        var assigned=(await ReadImages(s,projectId,ct)).Where(i=>i.FileId==id).OrderBy(i=>i.Role,StringComparer.Ordinal).ToArray();
        if(assigned.Length==0)throw new InvalidDataException("Image is not assigned to a project role.");
        var image=assigned[0];
        var response=await s.Image("api/v1/projects/"+Key(projectId)+"/images/files/"+id,ct);
        if(response.ContentType!=image.ContentType||response.Bytes.LongLength!=image.SizeBytes||!ImageSignature(image.ContentType,response.Bytes))
            throw new InvalidDataException("Project image size, type or signature changed.");
        // The file endpoint proves ownership, not current role assignment.
        // Recheck the assigned metadata before publishing the byte response.
        var after=(await ReadImages(s,projectId,ct)).Where(i=>i.FileId==id).OrderBy(i=>i.Role,StringComparer.Ordinal).ToArray();
        if(!assigned.SequenceEqual(after))throw new InvalidDataException("Project image assignment changed.");
        return new(response.Bytes,image.ContentType);
    }
    public Task<object> Load(long profileId,CancellationToken ct,string? expectedSource=null)
        =>connection.Run<object>(async (s,token)=>
    {
        // A missing upstream profile also returns [] from the projects endpoint.
        // Do not mistake deleted profile for a legitimate empty snapshot.
        string profile=Key(profileId);
        if(!(await ReadProfiles(s,token)).Any(p=>p.id==profile))
            throw new InvalidDataException("Selected resume profile no longer exists.");
        using var doc=await ReadProjects(s,profileId,token);
        var records=doc.RootElement.EnumerateArray().Select(r=>{
            var (lat,lon)=OfficeDataContract.Coordinates(r);
            string? T(string name)=>OfficeDataContract.Text(r,name);
            // Never import upstream local asset IDs. Images are registered
            // independently in Builder after source/role/byte validation.
            return new{
                recordId=LegacyId(r,"id",true),projectId=LegacyId(r,"id",true),hotelId=LegacyId(r,"hotelId"),
                hotelName=T("propertyName"),hotelNameFa=T("hotelNameFa"),hotelNameEn=T("hotelNameEn"),
                projectName=T("projectName"),cityFa=T("city"),cityEn=T("cityEn"),provinceFa=T("province"),provinceEn=T("provinceEn"),
                countryCode=T("countryCode")?.ToUpperInvariant(),country=T("country"),countryFa=T("countryFa"),countryEn=T("countryEn"),
                latitude=lat,longitude=lon,
                stars=OfficeDataContract.Integer(r,"hotelStars",1,5),projectYear=OfficeDataContract.Integer(r,"portfolioYear",0,3000),
                implementedSystems=OfficeDataContract.Systems(r),description=OfficeDataContract.Text(r,"description",60000),
                resumeText=OfficeDataContract.Text(r,"resumeText",60000),lastModified=OfficeDataContract.Timestamp(r)
            };
        }).ToArray();
        if(!(await ReadProfiles(s,token)).Any(p=>p.id==profile))
            throw new InvalidDataException("Selected resume profile changed during refresh.");
        return new{schemaVersion=1,source=new{provider="NSPOffice",profileId=profile,kind="legacy",connectionId=s.SourceId},loadedAt=DateTimeOffset.UtcNow.ToString("O"),records};
    },ct,OfficeConnection.RequireIdentity(expectedSource),TimeSpan.FromSeconds(90));
}

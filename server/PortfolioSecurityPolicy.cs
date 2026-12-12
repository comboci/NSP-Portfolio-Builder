using System.Net;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;

namespace NSP.Portfolio.Server;

internal static class PortfolioSecurityPolicy
{
    internal static readonly TimeSpan SessionLifetime=TimeSpan.FromHours(8);
    internal static IPAddress? Peer(HttpContext context)
    {
        var peer=context.Connection.RemoteIpAddress;
        return peer is not null&&peer.IsIPv4MappedToIPv6?peer.MapToIPv4():peer;
    }
    // Never use forwarded addresses to grant a local-only privilege.
    private static bool IsDirectLoopbackPeer(HttpContext context)
    {
        var peer=Peer(context);
        if(peer is null||!IPAddress.IsLoopback(peer))return false;
        foreach(var header in new[]{"Forwarded","X-Forwarded-For","X-Forwarded-Host","X-Forwarded-Proto","X-Real-IP"})
            if(context.Request.Headers.ContainsKey(header))return false;
        return true;
    }
    internal static bool IsLocalRequest(HttpContext context)
    {
        if(!IsDirectLoopbackPeer(context))return false;
        var host=context.Request.Host.Host;
        if(host.Equals("localhost",StringComparison.OrdinalIgnoreCase))return true;
        return IPAddress.TryParse(host.Trim('[',']'),out var address)&&IPAddress.IsLoopback(address);
    }
    // Explicit, development-only DNS aliases support the isolated insecure-origin
    // browser fixture. They never authorize local account or Office credentials.
    internal static bool IsDevelopmentLoopback(HttpContext context,IReadOnlyList<string> allowedHosts)
        =>IsLocalRequest(context)||(IsDirectLoopbackPeer(context)&&
           allowedHosts.Any(host=>host.Length>0&&string.Equals(host,context.Request.Host.Host,StringComparison.OrdinalIgnoreCase)));

    // Absent browser metadata is supported for native clients and diagnostics.
    // Present metadata must agree with the exact origin, not merely the site.
    internal static bool IsSameOrigin(HttpRequest request)
    {
        if(request.Headers.TryGetValue("Sec-Fetch-Site",out var site)&&
           (site.Count!=1||site[0] is not ("same-origin" or "none")))return false;
        if(!request.Headers.TryGetValue("Origin",out var origin))return true;
        if(origin.Count!=1||string.IsNullOrEmpty(origin[0]))return false;
        return string.Equals(origin[0],request.Scheme+"://"+request.Host.Value,StringComparison.OrdinalIgnoreCase);
    }
    internal static int WriteStatus(HttpRequest request)
    {
        if(!IsSameOrigin(request))return StatusCodes.Status403Forbidden;
        if(!request.Headers.TryGetValue("X-NSP-Write",out var marker)||marker.Count!=1||marker[0]!="1")
            return StatusCodes.Status400BadRequest;
        return 0;
    }
    internal static string InstanceScope(string dataRoot)
    {
        var path=Path.TrimEndingDirectorySeparator(Path.GetFullPath(dataRoot));
        if(OperatingSystem.IsWindows())path=path.ToUpperInvariant();
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(path)));
    }
}

// Bounded process-local registry. A cookie alone is not a valid session.
// A restart deliberately invalidates local sessions; no DB migration needed.
internal sealed class LocalSessionRegistry(TimeProvider clock,int capacity=4096)
{
    private sealed record Entry(string Name,string Stamp,bool RemoteAllowed,DateTimeOffset Expires);
    private readonly Dictionary<string,Entry> entries=new(StringComparer.Ordinal);
    private readonly object gate=new();

    internal string? Issue(string name,string stamp,bool remoteAllowed)
    {
        lock(gate)
        {
            var now=clock.GetUtcNow();
            foreach(var expiredId in entries.Where(p=>p.Value.Expires<=now).Select(p=>p.Key).ToArray())entries.Remove(expiredId);
            if(entries.Count>=capacity)return null;
            var id=Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(32));
            entries.Add(id,new(name,stamp,remoteAllowed,now+PortfolioSecurityPolicy.SessionLifetime));
            return id;
        }
    }
    internal bool Allows(string? id,string? name,string? stamp,bool local)
    {
        if(id is null||name is null||stamp is null)return false;
        lock(gate)
        {
            if(!entries.TryGetValue(id,out var entry))return false;
            if(entry.Expires<=clock.GetUtcNow()){entries.Remove(id);return false;}
            return entry.Name==name&&entry.Stamp==stamp&&(local||entry.RemoteAllowed);
        }
    }
    internal void Revoke(string? id)
    {
        if(id is null)return;
        lock(gate)entries.Remove(id);
    }
    internal void RevokeAccount(string name)
    {
        lock(gate)
            foreach(var id in entries.Where(p=>p.Value.Name==name).Select(p=>p.Key).ToArray())entries.Remove(id);
    }
}

// Separate bounded local/remote budgets keep one remote peer from consuming
// the localhost login budget. Use the actual peer, never caller headers.
internal sealed class LocalLoginBudget(TimeProvider clock,int perPeer=10,int perZone=80,int maxPeers=1024)
{
    private readonly object gate=new();
    private readonly Dictionary<string,int> peers=new(StringComparer.Ordinal);
    private DateTimeOffset window=DateTimeOffset.MinValue;
    private int localCount,remoteCount;
    internal bool TryAcquire(HttpContext context)
    {
        lock(gate)
        {
            var now=clock.GetUtcNow();
            if(now<window||now-window>=TimeSpan.FromMinutes(1))
            {window=now;peers.Clear();localCount=remoteCount=0;}
            bool local=PortfolioSecurityPolicy.IsLocalRequest(context);
            var key=(local?"L:":"R:")+(PortfolioSecurityPolicy.Peer(context)?.ToString()??"unknown");
            if((local?localCount:remoteCount)>=perZone)return false;
            if(!peers.TryGetValue(key,out var count)&&peers.Count>=maxPeers&&!local)return false;
            if(count>=perPeer)return false;
            peers[key]=count+1;
            if(local)localCount++;else remoteCount++;
            return true;
        }
    }
}

using System.Net;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Primitives;
using NSP.Portfolio.Server;

internal static class PortfolioSecurityPolicyTests
{
    private sealed class Clock:TimeProvider
    {
        internal DateTimeOffset Now=new(2026,1,1,0,0,0,TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow()=>Now;
    }
    private static DefaultHttpContext Request(string peer="127.0.0.1",string host="localhost:5088")
    {
        var context=new DefaultHttpContext();
        context.Connection.RemoteIpAddress=IPAddress.Parse(peer);
        context.Request.Scheme="http";context.Request.Host=new HostString(host);
        context.Request.Method="POST";return context;
    }
    internal static void Run(Action<bool,string> check)
    {
        var ctx=Request();
        check(PortfolioSecurityPolicy.IsLocalRequest(ctx),"local peer and loopback host");
        check(PortfolioSecurityPolicy.IsLocalRequest(Request("::ffff:127.0.0.1")),"mapped loopback peer");
        check(PortfolioSecurityPolicy.IsLocalRequest(Request("::1","[::1]:5088")),"IPv6 loopback");
        check(!PortfolioSecurityPolicy.IsLocalRequest(Request("192.168.1.40")),"remote peer cannot use loopback host");
        check(!PortfolioSecurityPolicy.IsLocalRequest(Request("127.0.0.1","portfolio.lan")),"non-loopback host cannot grant local privilege");
        check(PortfolioSecurityPolicy.IsDevelopmentLoopback(Request("127.0.0.1","portfolio-ci.test:5098"),["portfolio-ci.test"]),"explicit development-only browser alias");
        check(!PortfolioSecurityPolicy.IsDevelopmentLoopback(Request("127.0.0.1","portfolio-ci.test:5098"),[]),"unlisted development alias rejected");
        check(!PortfolioSecurityPolicy.IsDevelopmentLoopback(Request("192.168.1.40","portfolio-ci.test:5098"),["portfolio-ci.test"]),"remote peer cannot use development alias");
        ctx.Request.Headers["X-Forwarded-For"]="127.0.0.1";
        check(!PortfolioSecurityPolicy.IsLocalRequest(ctx),"forwarded request cannot grant local privilege");
        ctx=Request(); // New baseline request retains its ordinary Host header.
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==400,"missing write marker");
        ctx.Request.Headers["X-NSP-Write"]="1";
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==0,"native client without browser headers allowed");
        ctx.Request.Headers["Origin"]="http://localhost:5088";
        ctx.Request.Headers["Sec-Fetch-Site"]="same-origin";
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==0,"exact browser origin");
        foreach(var site in new[]{"same-site","cross-site","invalid"})
        {
            ctx.Request.Headers["Sec-Fetch-Site"]=site;
            check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==403,"reject browser site "+site);
        }
        ctx.Request.Headers["Sec-Fetch-Site"]="same-origin";
        ctx.Request.Headers["Origin"]="http://localhost:8085";
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==403,"different port is cross-origin");
        ctx.Request.Headers["Origin"]="null";
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==403,"opaque origin rejected");
        ctx.Request.Headers["Origin"]=new StringValues(new[]{"http://localhost:5088","http://localhost:5088"});
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==403,"duplicate Origin rejected");
        ctx.Request.Headers.Remove("Origin");
        ctx.Request.Headers["X-NSP-Write"]=new StringValues(new[]{"1","1"});
        check(PortfolioSecurityPolicy.WriteStatus(ctx.Request)==400,"duplicate write marker rejected");
        check(PortfolioSecurityPolicy.InstanceScope(Path.Combine(Path.GetTempPath(),"one"))!=
              PortfolioSecurityPolicy.InstanceScope(Path.Combine(Path.GetTempPath(),"two")),"cookie instance scopes differ");

        var clock=new Clock();
        var sessions=new LocalSessionRegistry(clock,2);
        var local=sessions.Issue("admin","stamp",false);
        var remote=sessions.Issue("admin","stamp",true);
        check(local is {Length:64}&&remote is {Length:64}&&local!=remote,"unique opaque session tickets");
        check(sessions.Allows(local,"admin","stamp",true)&&!sessions.Allows(local,"admin","stamp",false),"local-only session cannot be replayed remotely");
        check(sessions.Allows(remote,"admin","stamp",false),"remote-enabled session");
        check(!new LocalSessionRegistry(clock).Allows(remote,"admin","stamp",true),"restart rejects a still-valid previous process session");
        check(!sessions.Allows(remote,"other","stamp",true)&&!sessions.Allows(remote,"admin","changed",true),"session identity and stamp bound");
        check(sessions.Issue("other","stamp",true) is null,"session capacity bounded");
        sessions.Revoke(local);
        check(!sessions.Allows(local,"admin","stamp",true)&&sessions.Allows(remote,"admin","stamp",true),"logout revokes only the target session");
        var other=sessions.Issue("other","stamp",true);
        sessions.RevokeAccount("admin");
        check(!sessions.Allows(remote,"admin","stamp",true)&&sessions.Allows(other,"other","stamp",true),"password change revokes all account sessions only");
        clock.Now+=PortfolioSecurityPolicy.SessionLifetime;
        check(!sessions.Allows(other,"other","stamp",true),"server-side session expiry");
        check(sessions.Issue("admin","new",true) is not null,"expired sessions release capacity");

        var budget=new LocalLoginBudget(clock,perPeer:2,perZone:3,maxPeers:2);
        var a=Request("192.168.1.10","portfolio.lan");
        var b=Request("192.168.1.11","portfolio.lan");
        var c=Request("192.168.1.12","portfolio.lan");
        check(budget.TryAcquire(a)&&budget.TryAcquire(a)&&!budget.TryAcquire(a),"per-peer login limit");
        check(budget.TryAcquire(b)&&!budget.TryAcquire(c),"bounded remote zone and peer entries");
        check(budget.TryAcquire(Request()),"remote budget does not consume localhost budget");
        clock.Now+=TimeSpan.FromMinutes(1);
        check(budget.TryAcquire(a)&&budget.TryAcquire(c),"budget resets after one minute");
    }
}

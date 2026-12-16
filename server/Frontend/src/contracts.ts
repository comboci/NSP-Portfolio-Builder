export type Json = null | boolean | number | string | Json[] | {[key:string]:Json};
export type Entity='projects'|'persons'|'companies';
export interface Condition {field:string;operator:string;value?:string|number|boolean|(string|number|boolean)[]}
export interface Group {logic:'and'|'or';children:Filter[]}
export type Filter=Condition|Group;
export interface Selection {entity:Entity;filter:Filter|null;sort:string;descending:boolean;fields?:string[]|null}
export interface Query extends Selection {id:string;name:string;revision:string;selections?:Selection[];relationMode?:'separate'|'related';relationLogic?:'and'|'or'}
export interface SchemaField {name:string;type:'text'|'integer'|'boolean'|'system';nullable:boolean;sortable:boolean;operators:string[]}
export interface Schema {version:1;entity:Entity;connectionId:string;fields:SchemaField[];supportsRelated:boolean;missingOptionalFields?:string[];optionsWarning?:string;options?:Record<string,{complete:boolean;items:{value:string|number|boolean;label:string}[]}>;systemOptions?:{id:string;name?:string;code?:string}[]}
export interface ScopeToken {owner:unknown;workspace:string}
export interface QueryService {
 list():Query[];parts(query:Query):Selection[];token():ScopeToken;current(token:ScopeToken):boolean;
 check():Promise<string>;schema(entity:Entity,source:string,signal:AbortSignal):Promise<Schema>;
 fields:string[];labels:Record<string,string>;operators:Record<string,string>;
 compile(node:unknown,fields:SchemaField[],root?:boolean):Filter|null;
 preview(query:Query,page:number,source:string,signal:AbortSignal,token:ScopeToken):Promise<{entity:Entity;items:Record<string,unknown>[];hasMore:boolean;page:number;connectionId:string}[]>;
 save(query:Query,source:string,baseRevision:string|null,token:ScopeToken):Promise<Query>;
 remove(query:Query,token:ScopeToken):Promise<void>;
 legacyCount():number;migrate():Promise<{ok:boolean;message?:string}>;
}
// The compatibility boundary is intentionally the only untyped part of the
// module. Existing workspace shapes are owned and validated by the domain.
export interface Engine {
 bindings:Record<string,any>;readonly workspace:Record<string,any>;readonly route:string;
 readonly menu:[string,[string,string][]][];readonly storage:Record<string,any>;
 navigate(route:string):Promise<boolean|void>|boolean|void;refresh():void;close():Promise<boolean>;dispose():void;
}
export interface PortfolioServices {
 /** Absolute same-origin base of the Portfolio backend, including trailing slash. */
 baseUrl:string;
 databaseProvider:'sqlite-mig006'|'sqlserver-mig003';
 api?:{fetch:(url:URL,init:RequestInit)=>Promise<Response>};
 session?:{user:string;role:'manager'|'reader';localAccount?:boolean;reauthenticate?:()=>Promise<boolean>};
 permissions?:{canWrite:()=>boolean};
 routing?:{read:()=>unknown;write:(value:unknown,replace:boolean)=>void;subscribe?:(changed:()=>void)=>()=>void};
 assets?:{resolve:(value:string)=>string};
 notifications?:{error:(text:string)=>void;info:(text:string)=>void;success?:(text:string)=>void};
 /** Print the already checked, fixed-coordinate snapshot in a host-owned surface. */
 print?:(snapshot:HTMLElement,styles:string,onAfterPrint:()=>void)=>void;
 standalone?:boolean;
}
export interface PortfolioHandle {navigate:(route:string)=>Promise<boolean>;unmount:()=>Promise<boolean>}
export declare function mountPortfolio(container:HTMLElement,services:PortfolioServices):PortfolioHandle;

import type {ReactNode} from 'react';
import type {MenuProps} from 'antd';
import {AppstoreOutlined,BgColorsOutlined,BlockOutlined,BookOutlined,DashboardOutlined,DatabaseOutlined,FileTextOutlined,FolderOpenOutlined,PictureOutlined,ProfileOutlined,SettingOutlined,ToolOutlined} from '@ant-design/icons';
import {t} from './language';

type Leaf = {kind:'route';id:string;labelKey:string;icon:ReactNode};
type Group = {kind:'group';id:string;labelKey:string;icon:ReactNode;children:Leaf[]};
type MainMenuEntry = Leaf|Group;
type EngineMenu = ReadonlyArray<readonly [string,ReadonlyArray<readonly [string,string]>]>;
const routeIcons:Readonly<Record<string,ReactNode>>={
 'image-library':<PictureOutlined aria-hidden="true"/>,v93styles:<BgColorsOutlined aria-hidden="true"/>,
 v353components:<BlockOutlined aria-hidden="true"/>,library:<BookOutlined aria-hidden="true"/>,
 v137library:<ProfileOutlined aria-hidden="true"/>,dashboard:<DashboardOutlined aria-hidden="true"/>,
 v76projects:<FolderOpenOutlined aria-hidden="true"/>,settings:<SettingOutlined aria-hidden="true"/>,
 'graphics-diagnostics':<ToolOutlined aria-hidden="true"/>
};
const groups:Readonly<Record<string,{id:string;icon:ReactNode}>>={
 'فایل':{id:'group-file',icon:<FolderOpenOutlined aria-hidden="true"/>},
 'عملیات':{id:'group-actions',icon:<DatabaseOutlined aria-hidden="true"/>},
 'ساختار کاتالوگ':{id:'group-catalog-structure',icon:<AppstoreOutlined aria-hidden="true"/>}
};
const fallbackGroupIcons=[<FolderOpenOutlined aria-hidden="true"/>,<DatabaseOutlined aria-hidden="true"/>,<AppstoreOutlined aria-hidden="true"/>];
function route(id:string,labelKey:string):Leaf{
 return {kind:'route',id,labelKey,icon:Object.hasOwn(routeIcons,id)?routeIcons[id]:<FileTextOutlined aria-hidden="true"/>};
}
/** Engine owns effective routes; this registry only supplies stable navigation chrome.
 * All views use the existing guarded runtime.navigate and existing permission policy. */
export function buildMainMenuRegistry(menu:EngineMenu):MainMenuEntry[]{
 return [route('dashboard','داشبورد'),...menu.map(([labelKey,children],index):Group=>{
  const known=Object.hasOwn(groups,labelKey)?groups[labelKey]:undefined;
  return {kind:'group',id:known?.id??('group-legacy-'+encodeURIComponent(labelKey)),labelKey,
   icon:known?.icon??fallbackGroupIcons[index]??<ToolOutlined aria-hidden="true"/>,
   children:children.map(([id,label])=>route(id,label))};
 })];
}
/** Translate at render time; translation never becomes an identity or an action. */
export function mainMenuItems(entries:ReadonlyArray<MainMenuEntry>):NonNullable<MenuProps['items']>{
 return entries.map(entry=>entry.kind==='group'
  ?{key:entry.id,label:t(entry.labelKey),icon:entry.icon,children:mainMenuItems(entry.children)}
  :{key:entry.id,label:t(entry.labelKey),icon:entry.icon});
}

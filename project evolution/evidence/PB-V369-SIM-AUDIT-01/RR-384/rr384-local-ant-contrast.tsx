import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Button, Input, Modal} from 'antd';
import {StyleProvider} from '@ant-design/cssinjs';
const shadowMode=new URL(location.href).searchParams.get('mode')==='shadow';
const outer=document.querySelector('#surface'), stage=shadowMode?outer.attachShadow({mode:'open'}):outer;
const owner=document.createElement('div'),portals=document.createElement('div');stage.append(owner,portals);
function Panel(){const [open,setOpen]=useState(false);return <><Button id="trigger" onClick={()=>setOpen(true)}>Open vendor comparison</Button><Button id="outside">Adjacent outside control</Button><Modal open={open} getContainer={()=>portals} centered title="Pinned vendor comparison" footer={null} maskClosable={false} onCancel={()=>setOpen(false)}><Input aria-label="Vendor search"/><Button>First option</Button><Button>Last option</Button></Modal></>;}
createRoot(owner).render(<StyleProvider container={shadowMode?stage:document.head}><Panel/></StyleProvider>);

import {useEffect,useLayoutEffect,useContext,createContext,useRef,useState} from 'react';
import {useLocation,useNavigationType,useNavigate,useBlocker} from 'react-router';
import {resolveRoute,address} from './navigation.js';
import {centerSections} from '../features/backups/center-view.js';

const sections=centerSections.map(item=>item.id);
const Memory=createContext(null);

export function useWorkspaceRoute(tabs,closeMenu) {
  const location=useLocation();
  const navigate=useNavigate();
  const keys=tabs.map(([key])=>key);
  const legacy=['/','/index.html'].includes(location.pathname)&&location.hash.startsWith('#/');
  const route=resolveRoute(legacy?location.hash:location.pathname,keys,sections);
  useLayoutEffect(()=>{
    if(location.pathname!==route.path || location.hash || location.search)
      navigate(route.path,{replace:true,preventScrollReset:true});
  },[route.path,location,navigate]);
  useEffect(closeMenu,[location.key,closeMenu]);
  function open(key,part){
    closeMenu();
    if(!keys.includes(key))return;
    const next=resolveRoute(address(key,part),keys,sections);
    if(next.path!==route.path)navigate(next.path);
  }
  return {...route,open};
}

// Data lives only inside the current authenticated Workspace. Never store
// passwords, business records or draft values in URLs, history or storage.
export function NavigationSession({children}){
  const [memory]=useState(()=>({pages:new Map(),scroll:new Map(),dirty:new Set()}));
  const {key}=useLocation();
  const type=useNavigationType();
  useEffect(()=>{
    const warn=event=>{
      if(memory.dirty.size){event.preventDefault();event.returnValue='';}
    };
    window.addEventListener('beforeunload',warn);
    return ()=>window.removeEventListener('beforeunload',warn);
  },[memory]);
  const blocker=useBlocker(()=>memory.dirty.size>0);
  useEffect(()=>{
    if(blocker.state!=='blocked')return;
    if(window.confirm('Kaydedilmemiş değişiklikler var. Bu ekrandan ayrılmak istiyor musunuz?'))blocker.proceed();
    else blocker.reset();
  },[blocker]);
  useLayoutEffect(()=>{
    const prior=history.scrollRestoration;
    history.scrollRestoration='manual';
    return ()=>{history.scrollRestoration=prior;};
  },[]);
  useLayoutEffect(()=>{
    const target=type==='POP'?memory.scroll.get(key)||0:0;
    let y=target;
    function remember(){ y=window.scrollY; }
    function stop(){observer.disconnect();}
    function restore(){
      window.scrollTo(0,target);
      if(window.scrollY>=target-1)stop();
    }
    const observer=new ResizeObserver(restore);
    observer.observe(document.body);
    restore();
    const timer=setTimeout(stop,4000);
    const interrupts=['wheel','touchstart','keydown','pointerdown'];
    interrupts.forEach(e=>window.addEventListener(e,stop,{once:true}));
    window.addEventListener('scroll',remember);
    return ()=>{
      stop();clearTimeout(timer);
      interrupts.forEach(e=>window.removeEventListener(e,stop));
      window.removeEventListener('scroll',remember);
      memory.scroll.set(key,y);
      if(memory.scroll.size>100)memory.scroll.delete(memory.scroll.keys().next().value);
    };
  },[key,memory,type]);
  return <Memory.Provider value={memory}>{children}</Memory.Provider>;
}

export function useDirtyGuard(dirty){
  const memory=useContext(Memory);
  useLayoutEffect(()=>{
    if(!memory||!dirty)return;
    const token=Symbol();
    memory.dirty.add(token);
    return ()=>memory.dirty.delete(token);
  },[dirty,memory]);
}

// Only query controls and pagination are retained. Reload records from the API.
export function useListState(defaults){
  const {pages}=useContext(Memory);
  const {key,pathname}=useLocation();
  const module=pathname.split('/').slice(0,3).join('/');
  const pop=useNavigationType()==='POP';
  const saved=(pop&&pages.get(key))||pages.get(module);
  const [filters,setFilters]=useState(()=>saved?.filters??defaults);
  const start=useRef(saved?.offset??0);
  function remember(page){
    const state={filters:page.applied,offset:page.offset??0};
    pages.set(key,state);pages.set(module,state);
    while(pages.size>120)pages.delete(pages.keys().next().value);
  }
  return [filters,setFilters,start.current,remember];
}

// After logout a history traversal must not mount a protected page.
export function LoginLocation({children,reset}){
  const navigate=useNavigate();
  const {pathname}=useLocation();
  useEffect(()=>{
    if(reset&&pathname!=='/')navigate('/',{replace:true});
  },[reset,pathname,navigate]);
  return children;
}


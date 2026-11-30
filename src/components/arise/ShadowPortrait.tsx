import { Ghost } from "lucide-react";

export function ShadowPortrait({name}:{name?:string}) {
  const art=name==="Igris"?"/art/igris.webp":name==="Beru"?"/art/beru.webp":null;
  return art?<span className="shadow-portrait" role="img" aria-label={`${name} official artwork`} style={{backgroundImage:`url('${art}')`}}/>:<Ghost aria-hidden="true" size={52} className="text-slate-400"/>;
}

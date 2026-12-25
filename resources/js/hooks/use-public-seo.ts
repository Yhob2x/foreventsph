import { useEffect } from 'react'
import { useMarket } from '@/hooks/use-market'
export function usePublicSeo(title:string,description:string){
 const market=useMarket()
 useEffect(()=>{
  document.title=title?`${title} | foreventsPh`:`foreventsPh | Event suppliers in ${market}`
  const setMeta=(name:string,content:string,property=false)=>{
   const selector=property?`meta[property="${name}"]`:`meta[name="${name}"]`
   let element=document.head.querySelector<HTMLMetaElement>(selector)
   if(!element){element=document.createElement('meta');if(property)element.setAttribute('property',name);else element.name=name;document.head.append(element)}
   element.content=content
  }
  setMeta('description',description);setMeta('og:title',document.title,true);setMeta('og:description',description,true);setMeta('og:type','website',true)
 },[title,description,market])
}

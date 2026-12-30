import { useEffect } from 'react'
import { useMarket } from '@/hooks/use-market'
import { servedSeo } from '@/lib/served-page'
export function usePublicSeo(title:string,description:string){
 const market=useMarket()
 useEffect(()=>{
  const served=servedSeo()
  document.title=served?served.title:title?`${title} | foreventsPh`:`foreventsPh | Event suppliers in ${market}`
  const setMeta=(name:string,content:string,property=false)=>{
   const selector=property?`meta[property="${name}"]`:`meta[name="${name}"]`
   let element=document.head.querySelector<HTMLMetaElement>(selector)
   if(!element){element=document.createElement('meta');if(property)element.setAttribute('property',name);else element.name=name;document.head.append(element)}
   element.content=content
  }
  const text=served?.description||description
  setMeta('description',text);setMeta('og:title',document.title,true);setMeta('og:description',text,true);setMeta('og:type','website',true)
 },[title,description,market])
}

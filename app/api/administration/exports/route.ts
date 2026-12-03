import { unstable_rethrow } from "next/navigation";
import { makeDataExport } from "@/lib/data-exports/server";
export const maxDuration=60;
export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(origin){
  let sameHost=false;
  try{
   const originUrl=new URL(origin);
   // A reverse proxy can give Next an internal request URL. The original Host
   // still identifies the portal the browser contacted.
   sameHost=['https:','http:'].includes(originUrl.protocol)&&originUrl.host===(request.headers.get('host')??new URL(request.url).host);
  }catch{/* A malformed or opaque origin is never accepted. */}
  if(!sameHost)return Response.json({error:'This export must be requested from the portal.'},{status:403,headers:{'Cache-Control':'private, no-store'}});
 }
 try{
  const form=await request.formData(),result=await makeDataExport({kind:form.get('kind'),format:form.get('format'),from:form.get('from')??'',to:form.get('to')??'',branch:form.get('branch')??undefined});
  // Send completed files in chunks so larger valid exports use the hosting
  // platform's streaming response path rather than its buffered payload limit.
  const bytes=new Uint8Array(result.bytes);let offset=0;
  const stream=new ReadableStream<Uint8Array>({pull(controller){
   if(offset>=bytes.length){controller.close();return;}
   const end=Math.min(offset+64*1024,bytes.length);controller.enqueue(bytes.subarray(offset,end));offset=end;
  }});
  return new Response(stream,{headers:{'Content-Type':result.format==='csv'?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="${result.fileName}"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Export-Rows':String(result.rows)}});
 }catch(error){unstable_rethrow(error);return Response.json({error:error instanceof Error?error.message:'Export could not be completed.'},{status:400,headers:{'Cache-Control':'private, no-store'}});}
}

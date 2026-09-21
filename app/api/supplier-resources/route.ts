import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

const kinds=["vehicle","driver","accommodation","activity"] as const;
type Kind=typeof kinds[number];

export async function GET(request:Request){
 const auth=await requireAdmin(); if(auth.response)return auth.response;
 try{
  const supplierId=new URL(request.url).searchParams.get("supplierId");
  if(!supplierId)return NextResponse.json({error:"Supplier ID is required."},{status:400});
  const [vehicles,drivers,accommodations,activities]=await Promise.all([
   prisma.vehicle.findMany({where:{supplierId,active:true},orderBy:{name:"asc"}}),
   prisma.driver.findMany({where:{supplierId,active:true},orderBy:{name:"asc"}}),
   prisma.accommodation.findMany({where:{supplierId,active:true},orderBy:{name:"asc"}}),
   prisma.activity.findMany({where:{supplierId,active:true},orderBy:{name:"asc"}}),
  ]);
  return NextResponse.json({vehicles,drivers,accommodations,activities});
 }catch(error){console.error("Supplier resource list error",error);return NextResponse.json({error:"Unable to load supplier resources."},{status:500});}
}

export async function POST(request:Request){
 const auth=await requireAdmin(); if(auth.response)return auth.response;
 try{
  const body=await request.json(),kind:Kind=kinds.includes(body.kind)?body.kind:"" as Kind;
  const supplierId=typeof body.supplierId==="string"?body.supplierId:"";
  const name=typeof body.name==="string"?body.name.trim():"";
  if(!kind||!supplierId||!name)return NextResponse.json({error:"Supplier, resource type and name are required."},{status:400});
  const supplier=await prisma.supplier.findUnique({where:{id:supplierId}});
  if(!supplier)return NextResponse.json({error:"Supplier not found."},{status:404});
  let resource;
  if(kind==="vehicle")resource=await prisma.vehicle.create({data:{supplierId,name,type:typeof body.type==="string"?body.type.trim():undefined,capacity:Number.isInteger(body.capacity)?body.capacity:undefined}});
  if(kind==="driver")resource=await prisma.driver.create({data:{supplierId,name,phone:typeof body.phone==="string"?body.phone.trim():undefined}});
  if(kind==="accommodation")resource=await prisma.accommodation.create({data:{supplierId,name,location:typeof body.location==="string"?body.location.trim():undefined,category:typeof body.category==="string"?body.category.trim():undefined}});
  if(kind==="activity")resource=await prisma.activity.create({data:{supplierId,name,location:typeof body.location==="string"?body.location.trim():undefined,description:typeof body.description==="string"?body.description.trim():undefined}});
  return NextResponse.json({resource},{status:201});
 }catch(error){console.error("Supplier resource creation error",error);return NextResponse.json({error:"Unable to create supplier resource."},{status:500});}
}
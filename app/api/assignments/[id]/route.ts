import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/require-admin";

const statuses=["REQUESTED","CONFIRMED","COMPLETED","CANCELLED"] as const;

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdmin(); if(auth.response)return auth.response;
 try{
  const {id}=await params;
  const body=await request.json();
  const assignment=await prisma.bookingAssignment.findUnique({where:{id}});
  if(!assignment)return NextResponse.json({error:"Assignment not found."},{status:404});
  const data:any={};
  if(typeof body.status==="string"&&statuses.includes(body.status as typeof statuses[number]))data.status=body.status;
  if(typeof body.title==="string"&&body.title.trim())data.title=body.title.trim();
  if(typeof body.notes==="string")data.notes=body.notes.trim()||null;
  if(!Object.keys(data).length)return NextResponse.json({error:"No valid changes supplied."},{status:400});
  const updated=await prisma.bookingAssignment.update({where:{id},data,include:{supplier:true,vehicle:true,driver:true,accommodation:true,activity:true}});
  return NextResponse.json({assignment:updated});
 }catch(error){console.error("Assignment update error",error);return NextResponse.json({error:"Unable to update assignment."},{status:500});}
}

export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireAdmin(); if(auth.response)return auth.response;
 try{
  const {id}=await params;
  const assignment=await prisma.bookingAssignment.findUnique({where:{id}});
  if(!assignment)return NextResponse.json({error:"Assignment not found."},{status:404});
  await prisma.bookingAssignment.delete({where:{id}});
  return NextResponse.json({ok:true});
 }catch(error){console.error("Assignment deletion error",error);return NextResponse.json({error:"Unable to delete assignment."},{status:500});}
}
import { Prisma } from "@prisma/client";
import { prisma as db } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";

export type NotificationType = "ENQUIRY_RECEIVED"|"ENQUIRY_ADMIN_RECEIVED"|"ENQUIRY_DETAILS_ADDED"|"QUOTE_READY"|"QUOTE_UPDATED"|"QUOTE_ACCEPTED"|"BOOKING_CONFIRMED"|"BOOKING_STATUS_UPDATED"|"PAYMENT_RECEIVED"|"PAYMENT_FAILED"|"BALANCE_REMINDER"|"PAYMENT_DUE_REMINDER"|"JOURNEY_CLOSING_REMINDER"|"JOURNEY_COMPLETED"|"ITINERARY_UPDATED"|"EMAIL_VERIFICATION"|"PASSWORD_RESET"|"CANCELLATION_REQUESTED"|"CANCELLATION_DECISION";

export async function queueNotification(input:{type:NotificationType;recipientEmail:string;recipientName?:string;subject:string;payload:Prisma.InputJsonValue;dedupeKey?:string}) {
  if (!input.dedupeKey) {
    return db.notification.create({data:{type:input.type,recipientEmail:input.recipientEmail,recipientName:input.recipientName,subject:input.subject,payload:input.payload}});
  }

  return db.notification.upsert({
    where: { dedupeKey: input.dedupeKey },
    update: {},
    create: {
      dedupeKey: input.dedupeKey,
      type: input.type,
      recipientEmail: input.recipientEmail,
      recipientName: input.recipientName,
      subject: input.subject,
      payload: input.payload,
    },
  });
}
function esc(value:unknown){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"' :"&quot;","'":"&#39;"})[c]!);}
function render(n:{type:string;recipientName:string|null;subject:string;payload:unknown}){
 const p=(n.payload&&typeof n.payload==="object"?n.payload:{}) as Record<string,unknown>;
 const name=esc(n.recipientName||"there");
 const lines:Record<string,string>={
  ENQUIRY_RECEIVED:`Thank you for contacting Rose Safaris Africa. We have received your journey enquiry and our team will review it shortly. <a href="${esc(p.portalUrl)}">View your journey portal</a>.`,
  ENQUIRY_ADMIN_RECEIVED:`A new journey enquiry has been received from <strong>${esc(p.customerName)}</strong> (${esc(p.customerEmail)}). <strong>Phone:</strong> ${esc(p.customerPhone||"Not provided")}. <strong>Enquiry:</strong> ${esc(p.enquiryId)}. <strong>Destinations:</strong> ${esc(p.destinations)}. <strong>Travel dates:</strong> ${esc(p.travelDates)}. <strong>Travellers:</strong> ${esc(p.guests)}. <strong>Travel style:</strong> ${esc(p.travelStyle)}. <strong>Interests:</strong> ${esc(p.interests)}. <strong>Customer brief:</strong> ${esc(p.notes)}. <a href="${esc(p.adminUrl)}">Open the enquiry in Operations</a>.`,
  ENQUIRY_DETAILS_ADDED:`A customer has added new details to journey enquiry ${esc(p.enquiryId)}. Customer: ${esc(p.customerName)} (${esc(p.customerEmail)}). Details: ${esc(p.details)} <a href="${esc(p.portalUrl)}">Open the enquiry pipeline</a>.`,
  QUOTE_READY:`Your Rose Safaris Africa quote is ready. We have prepared a tailored proposal for your journey. <a href="${esc(p.portalUrl)}">Review your quote and continue</a>.`,
  QUOTE_UPDATED:`Your Rose Safaris Africa quote has been updated. Please review the latest price and payment terms in your private journey portal. <a href="${esc(p.portalUrl)}">Review your updated quote</a>.`,
  QUOTE_ACCEPTED:`Your Rose Safaris Africa quote has been accepted and booking ${esc(p.bookingReference)} is now ready in your portal. <a href="${esc(p.portalUrl)}">View your booking</a>. The booking is subject to our <a href="${esc(p.termsUrl)}">Terms & Conditions</a> and <a href="${esc(p.cancellationUrl)}">Cancellation & Refund Policy</a> (versions ${esc(p.policyVersion)}).`,
  BOOKING_CONFIRMED:`Your Rose Safaris Africa booking is confirmed. We look forward to welcoming you. <a href="${esc(p.portalUrl)}">View your journey</a>. Your booking remains subject to our <a href="${esc(p.termsUrl)}">Terms & Conditions</a> and <a href="${esc(p.cancellationUrl)}">Cancellation & Refund Policy</a> (versions ${esc(p.policyVersion)}).`,
  BOOKING_STATUS_UPDATED:`Your Rose Safaris Africa booking ${esc(p.bookingReference)} has been updated to <strong>${esc(p.status)}</strong>. <a href="${esc(p.portalUrl)}">View your journey</a>. Your booking remains subject to our <a href="${esc(p.termsUrl)}">Terms & Conditions</a> and <a href="${esc(p.cancellationUrl)}">Cancellation & Refund Policy</a> (versions ${esc(p.policyVersion)}).`,
  PAYMENT_RECEIVED:`We have received your payment for booking ${esc(p.bookingReference)}. Your remaining balance is ${esc(p.remainingFormatted)}. <a href="${esc(p.portalUrl)}">View your booking</a>. The booking remains subject to our <a href="${esc(p.termsUrl)}">Terms & Conditions</a> and <a href="${esc(p.cancellationUrl)}">Cancellation & Refund Policy</a> (versions ${esc(p.policyVersion)}).`,
  PAYMENT_FAILED:`We could not confirm your payment for booking ${esc(p.bookingReference)}. Please try again or contact our team.`,
  BALANCE_REMINDER:`This is a reminder that booking ${esc(p.bookingReference)} has an outstanding balance of ${esc(p.balanceFormatted)}. <a href="${esc(p.portalUrl)}">View payment details</a>.`,
  PAYMENT_DUE_REMINDER:`Your Rose Safaris Africa journey ${esc(p.bookingReference)} is approaching and an outstanding balance of <strong>${esc(p.balanceFormatted)}</strong> remains. Please complete payment before your travel date so we can keep your arrangements secured. <a href="${esc(p.portalUrl)}">Complete payment</a>.`,
  JOURNEY_CLOSING_REMINDER:`${p.closed ? "Your Rose Safaris Africa journey has now closed because the travel period began without the required payment. If you would still like to travel, please contact our team and we can discuss a new journey request." : `Your Rose Safaris Africa journey ${esc(p.bookingReference)} is approaching its travel date and payment is still outstanding. We will close the journey if the required payment is not received before the journey begins.`} <a href="${esc(p.portalUrl)}">Review your journey</a>.`,
  JOURNEY_COMPLETED:`Thank you for choosing Rose Safaris Africa. We hope your journey was memorable and we are grateful to have been part of your time in Kenya. Your journey ${esc(p.bookingReference)} is now closed. <a href="${esc(p.portalUrl)}">View your journey</a>.`,
  CANCELLATION_DECISION:`${esc(p.message||"There is an update regarding your journey.")} <a href="${esc(p.portalUrl)}">View your journey</a>.`,
  ITINERARY_UPDATED:`Your Rose Safaris Africa itinerary has been updated. Please review the latest itinerary details. <a href="${esc(p.portalUrl)}">View your itinerary</a>.`,
  EMAIL_VERIFICATION:`Please verify your Rose Safaris Africa email address: ${esc(p.verificationUrl)}`,
  PASSWORD_RESET:`Use this secure link to reset your Rose Safaris Africa password: ${esc(p.resetUrl)}`
 };
 const message=lines[n.type]||"There is an update to your Rose Safaris Africa booking."; 
 const textMessage=message.replace(/<a href="([^"]+)">([^<]+)<\/a>/g,"$2: $1").replace(/<[^>]+>/g,"");
 const days=Array.isArray(p.days)?p.days as Array<Record<string,unknown>>:[];
 const itineraryHtml=n.type==="ITINERARY_UPDATED"&&days.length?"<div style=\"margin:24px 0;border-top:1px solid #ddd\">"+days.map(d=>"<div style=\"padding:16px 0;border-bottom:1px solid #eee\"><strong>DAY "+esc(d.dayNumber)+"</strong><h3 style=\"margin:6px 0\">"+esc(d.title||"Journey day")+"</h3><p><strong>"+esc(d.location||"")+"</strong> · "+esc(d.date||"")+"</p><p style=\"line-height:1.6\">"+esc(d.description||"")+"</p></div>").join("")+"</div>":"";
 const itineraryText=n.type==="ITINERARY_UPDATED"&&days.length?"\n\n"+days.map(d=>"DAY "+String(d.dayNumber)+": "+String(d.title||"Journey day")+"\\n"+String(d.location||"")+" · "+String(d.date||"")+"\\n"+String(d.description||"")).join("\n\n"):"";
 return {html:`<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><h2>ROSE SAFARIS AFRICA</h2><p>Dear ${name},</p><p>${message}</p>${itineraryHtml}<p>Regards,<br>Rose Safaris Africa</p></div>`,text:`Dear ${n.recipientName||"there"},

${textMessage}${itineraryText}

Rose Safaris Africa`};
}
function daysUntil(target: Date, now = new Date()) {
 const targetDate=new Date(target); targetDate.setUTCHours(0,0,0,0);
 const today=new Date(now); today.setUTCHours(0,0,0,0);
 return Math.round((targetDate.getTime()-today.getTime())/86400000);
}

export async function queueBalanceReminders(){
 const bookings=await db.booking.findMany({where:{status:{in:["PENDING","CONFIRMED"]},balanceMinor:{gt:0}},include:{customer:true}});
 for(const booking of bookings){
  if(!booking.travelStart) continue;
  const days=daysUntil(booking.travelStart);
  const milestone=days===7?"7D":days===3?"3D":days===1?"1D":days===0?"TODAY":null;
  const today=new Date();
  const dayOfWeek=today.getUTCDay();
  const twiceWeekly=days>7 && (dayOfWeek===1 || dayOfWeek===4);
  if(!milestone && !twiceWeekly) continue;
  const type=days<=1?"JOURNEY_CLOSING_REMINDER":"PAYMENT_DUE_REMINDER";
  const cadence=milestone||"TWICE_WEEKLY";
  const calendarDay=today.toISOString().slice(0,10);
  const dedupeKey="PAYMENT_DUE_REMINDER:"+booking.id+":"+cadence+":"+calendarDay;
  await queueNotification({type,recipientEmail:booking.customer.email,recipientName:booking.customer.name,subject:days<=1?"Your Rose Safaris Africa journey is approaching":"Your Rose Safaris Africa journey — payment reminder",payload:{bookingReference:booking.reference,balanceFormatted:booking.currency+" "+(booking.balanceMinor/100).toFixed(2),portalUrl:(process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com")+"/account"},dedupeKey}).catch(error=>{if(!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2002")throw error;});
 }

 const quotes=await db.quote.findMany({where:{status:"SENT",enquiry:{is:{startDate:{not:null}}}},include:{enquiry:{include:{customer:true}}}});
 for(const quote of quotes){
  const days=daysUntil(quote.enquiry.startDate!);
  const milestone=days===7?"7D":days===3?"3D":days===1?"1D":null;
  if(!milestone) continue;
  const baseUrl=process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com";
  await queueNotification({type:"JOURNEY_CLOSING_REMINDER",recipientEmail:quote.enquiry.customer.email,recipientName:quote.enquiry.customer.name,subject:"Your Rose Safaris Africa journey is approaching",payload:{bookingReference:"your journey",balanceFormatted:quote.currency+" "+(quote.totalMinor/100).toFixed(2),portalUrl:baseUrl+"/account",closed:false},dedupeKey:"QUOTE_JOURNEY_CLOSING:"+quote.id+":"+milestone}).catch(error=>console.error("Quote journey reminder error",error));
 }
}

export async function closeUnpaidJourneys(){
 const now=new Date();
 const quotes=await db.quote.findMany({where:{status:"SENT",enquiry:{startDate:{not:null,lte:now}}},include:{enquiry:{include:{customer:true}}}});
 let closed=0;
 for(const quote of quotes){
  const changed=await db.$transaction(async tx=>{
   const current=await tx.quote.findUnique({where:{id:quote.id}});
   if(!current||current.status!=="SENT") return false;
   await tx.quote.update({where:{id:quote.id},data:{status:"EXPIRED"}});
   await tx.journeyEnquiry.update({where:{id:quote.enquiryId},data:{status:"CLOSED"}});
   return true;
  });
  if(!changed) continue;
  closed++;
  const baseUrl=process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com";
  await queueNotification({type:"JOURNEY_CLOSING_REMINDER",recipientEmail:quote.enquiry.customer.email,recipientName:quote.enquiry.customer.name,subject:"Your Rose Safaris Africa journey has closed",payload:{bookingReference:quote.id,balanceFormatted:quote.currency+" "+(quote.totalMinor/100).toFixed(2),portalUrl:baseUrl+"/account",closed:true},dedupeKey:"JOURNEY_CLOSED:"+quote.id}).catch(error=>console.error("Journey closure notification error",error));
 }
 return {closed};
}

export async function completePastJourneys(){
 const today=new Date(); today.setUTCHours(0,0,0,0);
 const bookings=await db.booking.findMany({where:{status:{in:["CONFIRMED","IN_PROGRESS"]},travelEnd:{not:null,lt:today}},include:{customer:true}});
 let completed=0;
 for(const booking of bookings){
  const changed=await db.booking.updateMany({where:{id:booking.id,status:{in:["CONFIRMED","IN_PROGRESS"]}},data:{status:"COMPLETED"}});
  if(!changed.count) continue;
  completed++;
  const baseUrl=process.env.BETTER_AUTH_URL||process.env.URL||"https://rosesafarisafrica.com";
  await queueNotification({type:"JOURNEY_COMPLETED",recipientEmail:booking.customer.email,recipientName:booking.customer.name,subject:"Thank you for choosing Rose Safaris Africa",payload:{bookingReference:booking.reference,portalUrl:baseUrl+"/account"},dedupeKey:"JOURNEY_COMPLETED:"+booking.id}).catch(error=>console.error("Journey completion notification error",error));
 }
 return {completed};
}
export async function processPendingNotifications(limit=25){
 const staleCutoff=new Date(Date.now()-15*60*1000);
 await db.notification.updateMany({
  where:{status:"PROCESSING",claimedAt:{lt:staleCutoff}},
  data:{status:"PENDING",claimedAt:null},
 });

 let processed=0;
 let sent=0;

 for(let i=0;i<limit;i++){
  const notification=await db.$transaction(async tx=>{
   const candidate=await tx.notification.findFirst({
    where:{status:"PENDING",attempts:{lt:5}},
    orderBy:{createdAt:"asc"},
   });
   if(!candidate) return null;

   const claimed=await tx.notification.updateMany({
    where:{id:candidate.id,status:"PENDING",attempts:{lt:5}},
    data:{status:"PROCESSING",claimedAt:new Date()},
   });
   if(!claimed.count) return null;

   return tx.notification.findUnique({where:{id:candidate.id}});
  });
  if(!notification) continue;

  processed++;
  try{
   const rendered=render(notification);
   await sendEmail({
    to:notification.recipientEmail,
    subject:notification.subject,
    ...rendered,
    idempotencyKey:"rose-safaris-notification:"+notification.id,
   });
   await db.notification.update({
    where:{id:notification.id},
    data:{status:"SENT",sentAt:new Date(),claimedAt:null,attempts:{increment:1}},
   });
   sent++;
  }catch(error){
   await db.notification.update({
    where:{id:notification.id},
    data:{
     status:"PENDING",
     claimedAt:null,
     attempts:{increment:1},
     lastError:error instanceof Error?error.message:"EMAIL_SEND_FAILED",
    },
   });
  }
 }
 return {processed,sent};
}

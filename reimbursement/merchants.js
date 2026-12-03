// Fixed public destinations; never interpolate private identifiers.
export const PROVIDERS={
 delta:{name:'Delta',label:'My Receipts',url:'https://www.delta.com/trip-management/receipts',hint:'Sign in for historical receipts (24 months).',help:'https://www.delta.com/us/en/need-help/support-other-information'},
 american:{name:'American Airlines',label:'Ticket receipts',url:'https://www.aa.com/your-receipts/',hint:'Direct bookings only; agency-issued tickets require the booking source.',preferred:'ticket'},
 southwest:{name:'Southwest',label:'Past trips',url:'https://www.southwest.com/loyalty/myaccount/trips/past?clk=HC_Booking_1287_CTA1',hint:'Sign in, then Trips > Past > View Receipt (18 months).',help:'https://support.southwest.com/helpcenter/article/past-flight-receipt'},
 air_canada:{name:'Air Canada',label:'Past travel receipt request',url:'https://www.aircanada.com/content/aircanada/us/en/aco/home/fly/customer-support/contact-us.html',hint:'Use Ticket Receipts / Billing Enquiries > Past Travel.'},
 venetian:{name:'Palazzo / Venetian',label:'Guest folio',url:'https://www.venetianlasvegas.com/resort/mobile-check-in-out-guest-folio.html',hint:'Use guest surname, suite number and confirmation. Contact billing if unavailable.'},
 hilton:{name:'Hilton',label:'Stay receipt help',url:'https://www.hilton.com/en/help-center/reservations/how-to-get-a-copy-of-your-stay-receipt/',hint:'Your Stays > Previous stays > View Receipt; up to 12 months.'},
 marriott:{name:'Marriott / Sheraton',label:'Past stays',url:'https://help.marriott.com/s/article/find-past-reservations-account',hint:'Sign in, then My Trips > Activity; download folio if available.'},
 hyatt:{name:'Hyatt',label:'Retrieve hotel bill',url:'https://www.hyatt.com/en-US/contact-hyatt/retrieve-hotel-bill',hint:'Guest name, property, dates and payment verification required.'}
};
export const AGENCIES={
 'Capital One Travel':{name:'Capital One Travel',label:'My Trips',url:'https://travel.capitalone.com/',hint:'Sign in and locate the trip; request official purchase receipt.',preferred:'agency_reference'},
 'Amex Travel':{name:'Amex Travel',label:'Manage My Bookings',url:'https://www.americanexpress.com/en-ca/travel/',hint:'Open Manage My Bookings and locate the receipt or itinerary.',preferred:'booking_reference'}
};
export const ID_KINDS=['confirmation','booking_reference','agency_reference','ticket','historical_ticket','folio','folio_window','invoice','receipt','room','suite','floor','online_booking'];
export const ID_LABELS={confirmation:'Confirmation',booking_reference:'Booking reference',agency_reference:'Agency reference',ticket:'Ticket number',historical_ticket:'Earlier / exchanged ticket',folio:'Folio number',folio_window:'Folio ID / window',invoice:'Invoice',receipt:'Receipt',room:'Room number',suite:'Suite number',floor:'Floor',online_booking:'Online booking number'};
export function providerFor(merchant){
 const s=(merchant||'').toLowerCase().trim();
 if(s.includes('delta'))return 'delta';if(s.includes('american airlines'))return 'american';
 if(s.includes('southwest'))return 'southwest';if(s.includes('air canada'))return 'air_canada';
 if(s.includes('palazzo')||s.includes('venetian'))return 'venetian';
 if(s.includes('hilton'))return 'hilton';if(s.includes('marriott')||s.includes('sheraton'))return 'marriott';if(s.includes('hyatt'))return 'hyatt';
 return null;
}
export function typedIdentifiers(confirmation,identifiers,agency){
 const out=[];const add=(kind,value)=>{if(value&&!out.some(x=>x.kind===kind&&x.value===value))out.push({kind,value});};
 for(const c of (confirmation||'').split(' / '))add(agency==='Amex Travel'?'booking_reference':'confirmation',c);
 for(const value of identifiers||[]){
  const m=/^(Ticket|Invoice|Receipt|Folio) (.+)$/.exec(value);
  if(m&&!(m[1]==='Folio'&&m[2]==='A'))add(m[1].toLowerCase(),m[2]);
  else if(/^H-/.test(value))add('agency_reference',value);
 }
 return out;
}
export function normalizeProvider(merchant,agency){
 let m=merchant||null,a=agency||null;
 if(m&&m.includes(' / ')){const [first,...rest]=m.split(' / ');if(Object.hasOwn(AGENCIES,first)){a=a||first;m=rest.join(' / ');}}
 return {merchant:m,booking_agency:a};
}
export function retrieval(r){
 const p=Object.hasOwn(PROVIDERS,r.provider_id)?PROVIDERS[r.provider_id]:null;
 const a=Object.hasOwn(AGENCIES,r.booking_agency)?AGENCIES[r.booking_agency]:null;
 const ids=r.booking_identifiers||[];
 const pick=(entry,role)=>{
  const kinds=role==='agency'?['agency_reference','online_booking','booking_reference']:r.category==='hotel'?['confirmation','folio','booking_reference','invoice']:entry.preferred==='ticket'?['ticket','confirmation']:['confirmation','ticket'];
  for(const kind of kinds){const x=ids.find(x=>x.kind===kind);if(x)return x;}return null;
 };
 const make=(entry,role)=>entry?{...entry,role,identifier:pick(entry,role)}:null;
 // AA explicitly excludes third-party tickets; prioritize actual issuer for acquisition.
 const agencyRequired=r.provider_id==='american'&&a;
 const primary=agencyRequired?make(a,'agency'):make(p,'provider')||make(a,'agency');
 const alternate=agencyRequired?make(p,'provider'):p&&a?make(a,'agency'):null;
 return {primary,alternate,agencyRequired:!!agencyRequired};
}

export const identifierKey=x=>['ticket','historical_ticket'].includes(x.kind)?'ticket:'+x.value.replace(/[\s-]/g,''):(['confirmation','booking_reference','agency_reference'].includes(x.kind)?'reference':x.kind)+':'+x.value.trim().toUpperCase();
export function primaryConfirmation(ids){return ids.find(x=>x.kind==='confirmation')?.value||null;}

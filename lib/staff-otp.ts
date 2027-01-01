import 'server-only'
import { createHmac } from 'node:crypto'
export function getOtpWindow(nowMs=Date.now()){return{windowIndex:Math.floor(nowMs/60000),secondsRemaining:60-Math.floor((nowMs%60000)/1000)}}
export function generateEmployeeOtp(employeeId:string,windowIndex:number){const secret=process.env.STAFF_OTP_SECRET?.trim();if(!secret)throw new Error('Missing STAFF_OTP_SECRET environment variable');const digest=createHmac('sha256',secret).update(`${employeeId}:${windowIndex}`).digest();return String(digest.readUInt32BE(0)%1000000).padStart(6,'0')}

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
const options={ N:32768, r:8, p:3, maxmem:64*1024*1024 };
export function validPassword(value) {
 return typeof value==='string' && [...value].length>=12 && [...value].length<=128 && Buffer.byteLength(value)<=512;
}
export async function hashPassword(password) {
 if (!validPassword(password)) throw new Error('Parola 12–128 karakter olmalı.');
 const salt=randomBytes(16).toString('hex');
 const key=await derive(password,salt,64,options);
 return `scrypt$32768$8$3$${salt}$${key.toString('hex')}`;
}
const dummy='scrypt$32768$8$3$'+'0'.repeat(32)+'$'+'0'.repeat(128);
export async function verifyPassword(password, stored) {
 const format=/^scrypt\$32768\$8\$3\$[a-f0-9]{32}\$[a-f0-9]{128}$/;
 const usable=typeof stored==='string' && format.test(stored);
 const parts=(usable?stored:dummy).split('$');
 const input=typeof password==='string' && Buffer.byteLength(password)<=512?password:'';
 const actual=await derive(input,parts[4],64,options);
 const match=timingSafeEqual(actual,Buffer.from(parts[5],'hex'));
 return usable && match;
}

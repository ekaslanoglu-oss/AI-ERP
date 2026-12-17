import {writeFile} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {randomBytes} from 'node:crypto';
const path=process.argv[2];
if(!path||!isAbsolute(path))throw Error('Yeni anahtar dosyasının mutlak yolunu girin.');
await writeFile(path,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'});
console.log('Yeni anahtar oluşturuldu. Güvenli bir çevrimdışı kopyasını alın.');

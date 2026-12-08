// Local / container run: `npm start` → http://localhost:3000
import { openDb } from './db.js';
import { makeApp } from './app.js';

const port = +process.env.PORT || 3000;
const db = await openDb();
makeApp(db).listen(port, () => console.log(`4aLangHa Simulator: http://localhost:${port}`));

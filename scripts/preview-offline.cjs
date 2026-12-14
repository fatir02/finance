const express=require('express');
const path=require('node:path');
const app=express();
app.use(express.static(path.join(__dirname,'../mobile-dist')));
app.listen(process.env.PORT||3000,'127.0.0.1',()=>console.log('Pratinjau TirFinance offline: http://127.0.0.1:'+(process.env.PORT||3000)));

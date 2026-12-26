import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import path from "node:path";
const html=await readFile(path.join(path.dirname(fileURLToPath(import.meta.url)),"worldforge-reference.html"),"utf8");

test("modeler HTML closes its stylesheet before bootstrap and module scripts",()=>{
 const styleOpen=html.indexOf("<style>"),styleClose=html.indexOf("</style>"),firstScript=html.indexOf("<script");
 assert.ok(styleOpen>=0,"stylesheet opening tag exists");
 assert.ok(styleClose>styleOpen,"stylesheet closing tag exists");
 assert.ok(firstScript>styleClose,"scripts are parsed as scripts, not CSS text");
 assert.ok(html.indexOf("<body>",styleClose)>styleClose,"body markup follows the stylesheet");
 assert.match(html,/<script type="module">/,"module script is present");
});

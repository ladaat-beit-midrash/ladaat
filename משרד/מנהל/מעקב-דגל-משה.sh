cd /home/user/ladaat
since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
while true; do
  out=$(node -e '
const db=require("./site/tools/live-db.js");
(async()=>{const r=await db.sql("select left(id::text,8) id, left(replace(text,chr(10),\x27 \x27),160) s from contacts where status=\x27new\x27 and created_by=\x27162a8d58-2614-47a8-a261-f93652c0f8a5\x27 and created_at>\x27"+process.argv[1]+"\x27");r.forEach(x=>console.log(x.id,x.s))})().catch(()=>{})' "$since" 2>/dev/null)
  if [ -n "$out" ]; then echo "דיווח חדש ממשה:"; echo "$out"; exit 0; fi
  sleep 180
done

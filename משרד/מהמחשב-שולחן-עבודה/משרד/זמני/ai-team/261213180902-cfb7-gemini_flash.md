).sort((a, b) => b.length - a.length).join("|");
```
WAIT!
Look at line:
`const TRS = Object.keys(FACTS.סוף).sort((a, b) => b.length - a.length).join("|");`
Wait! Is `FACTS` defined inside `guardGemara` parameters?
YES! `guardGemara(answer: string, read: ..., FACTS:
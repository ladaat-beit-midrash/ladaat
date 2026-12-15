if (n.style.fontStyle === "italic") k = mk("*", "*", k);` -> `k` becomes `"* **" + innerText + "** *"`.
Third: `if (/underline/.test(td)) k = mk("__", "__", k);` -> `k` becomes `"__* **" + innerText + "** *__"`.
Wait! Is `+fw` in `+fw >= 600` safe?
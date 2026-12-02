const fns = ["floor", "ceil", "trunc", "round", "sqrt", "sin", "cos", "tan", "atan2", "exp", "log", "pow", "log2", "log10", "log1p", "expm1", "cbrt", "hypot", "sinh", "cosh", "tanh", "asin", "acos", "atan", "asinh", "acosh", "atanh", "fround", "abs", "sign"];
const xs = [100, 2.5, -2.5, 0.5, 1e300, 3, 7.25, 1e-10, 0.999];
const out = [];
for (const f of fns) for (const x of xs) { const v = f === "atan2" || f === "pow" || f === "hypot" ? Math[f](x, 1.5) : Math[f](x); out.push(`${f}(${x})=${v}`); }
out.push("isFinite(100)=" + isFinite(100), "100%7=" + (100 % 7), "5.5%2=" + (5.5 % 2), "parseFloat=" + parseFloat("1.25e3"), "toString=" + (123.456).toString(), "floor==" + (Math.floor(100) === 100));
print(out.join("\n"));

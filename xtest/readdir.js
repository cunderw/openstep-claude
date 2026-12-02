// readdir.js DIR: os.readdir and the shim's fs.readdirSync on DIR (names sorted).
import * as os from "qjs:os";
const dir = scriptArgs[1] || ".";
const [names, err] = os.readdir(dir);
print("os.readdir", err, JSON.stringify(names.sort()));

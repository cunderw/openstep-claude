import { promises } from "./stream.js";
export const pipeline = promises.pipeline, finished = promises.finished;
export default promises;

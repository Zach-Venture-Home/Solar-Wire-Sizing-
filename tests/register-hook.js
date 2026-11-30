import { register } from "node:module";

register(new URL("./strip-query.mjs", import.meta.url), import.meta.url);

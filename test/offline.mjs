import { end, mockAll } from "./fixtures.mjs";

Date.now = () => end;
mockAll();

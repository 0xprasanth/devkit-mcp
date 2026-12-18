#!/usr/bin/env node
import { dispatch } from "../dist/commands.js";

await dispatch(process.argv.slice(2));

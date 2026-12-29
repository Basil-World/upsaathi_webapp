"use client";

import { createContext, useContext } from "react";

/** True inside the demo. Anything that touches this phone or needs an account checks it. */
export const DemoContext = createContext(false);
export const useDemo = () => useContext(DemoContext);

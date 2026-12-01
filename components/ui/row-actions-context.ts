"use client";

import { createContext } from "react";

export const RowActionsContext = createContext<(() => void) | null>(null);

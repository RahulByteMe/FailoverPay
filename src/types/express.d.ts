import type { Merchant } from "../generated/prisma/client.js";

declare global {
  namespace Express {
    interface Request {
      merchant?: Merchant;
    }
  }
}

export {};
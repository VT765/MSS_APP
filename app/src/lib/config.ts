/** Company details shown in the app (set in .env.local) */
export const COMPANY = {
  name: "Maruti Service",
  helpline: (import.meta.env.VITE_HELPLINE as string | undefined) ?? "",
};

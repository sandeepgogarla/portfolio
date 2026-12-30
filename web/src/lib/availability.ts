import type { Profile } from "./content";

const standard: Record<Profile["availability"], string> = {
  open: "I am taking on new work",
  limited: "I have room for one more project",
  closed: "I am not taking on new work right now",
};

/** Your own words if there are any, without a full stop so it can stand anywhere. */
export const availabilityNote = ({ availability, availability_note }: Profile) =>
  (availability_note || standard[availability]).replace(/\.$/, "");

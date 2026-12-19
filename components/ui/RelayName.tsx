/** "D. LaMastra" for "Danny LaMastra": the first name to an initial, the rest
 *  as is ("S. Luna Jr"). A one-word name stays whole. */
export const shortName = (name: string): string => {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? name : `${parts[0][0]}. ${parts.slice(1).join(" ")}`;
};

/** A relay leg's name: initial + last name on phones, where four full names
 *  wrap over several lines; the full name from sm up. Only one of the two is
 *  displayed, so screen readers read one name. */
export default function RelayName({ name }: { name: string }) {
  return (
    <>
      <span className="sm:hidden">{shortName(name)}</span>
      <span className="hidden sm:inline">{name}</span>
    </>
  );
}

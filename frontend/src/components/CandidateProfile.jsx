import LineReveal from "./LineReveal";

export default function CandidateProfile({ candidate, number, nameId, animateName = true }) {
  const { name, age, major, talent } = candidate;
  const details = [["Age", age], ["Major", major], ["Talent", talent]].filter(([, value]) => value);

  return (
    <>
      <div className="voter-candidate-heading">
        <LineReveal as="h3" id={nameId} enabled={animateName} direction="right">{name}</LineReveal>
        <span>No. {number}</span>
      </div>
      {details.length > 0 && (
        <dl className="voter-candidate-details">
          {details.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      )}
    </>
  );
}

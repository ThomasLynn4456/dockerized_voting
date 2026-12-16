export default function CandidateProfile({ candidate, number, nameId }) {
  const { name, age, major, talent } = candidate;
  const details = [["Age", age], ["Major", major], ["Talent", talent]].filter(([, value]) => value);

  return (
    <>
      <div className="voter-candidate-heading">
        <h3 id={nameId}>{name}</h3>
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

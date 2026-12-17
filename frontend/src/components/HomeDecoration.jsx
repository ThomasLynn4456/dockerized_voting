import "./HomeDecoration.css";

// Shared by the real homepage and admin thumbnails. Every prop sits on a wall,
// shelf or bench; the SVG never receives pointer or keyboard events.
function Ledge() {
  return <path className="room-ledge" d="M0 151h154v7H0zm12 7h5v6h-5zm125 0h5v6h-5z" />;
}
function Bench({ children }) {
  return <><ellipse className="room-contact" cx="78" cy="149" rx="65" ry="6" /><path className="room-wood" d="M8 112h136v10H8zM18 122h7v28h-7zm111 0h7v28h-7z" /><path className="room-edge" d="M8 112l10-7h118l8 7z" />{children}</>;
}
function Frame({ children }) {
  return <><rect className="room-dark" x="14" y="14" width="124" height="92" rx="2" /><rect className="room-paper" x="19" y="19" width="114" height="82" />{children}</>;
}
function Server() {
  return <><ellipse className="room-contact" cx="72" cy="151" rx="55" ry="7" /><path className="room-edge" d="M31 26 43 18h67l-12 8v120l12-8V18" /><rect className="room-dark" x="31" y="26" width="67" height="120" rx="3" />{[36, 58, 80, 102].map(y => <g key={y}><rect className="room-metal" x="38" y={y} width="53" height="16" rx="2" /><path d={`M44 ${y+5}h26m-26 5h26`} /><circle className="room-led" cx="83" cy={y+8} r="2" /></g>)}<path d="M39 131h50M105 138h30V98h15" /><path className="room-wire" d="M105 142h34V98h11" /></>;
}
function Workstation() {
  return <Bench><rect className="room-dark" x="29" y="42" width="81" height="53" rx="3" /><rect className="room-screen" x="34" y="47" width="71" height="42" /><path className="room-paper-line" d="m43 60 6 5-6 5m14 0h18m-32 8h47" /><path className="room-metal" d="M65 95v9H51v4h38v-4H75v-9" /><rect className="room-metal" x="112" y="83" width="27" height="22" rx="2" /><path d="M117 90h16m-16 5h16" /><circle className="room-led" cx="131" cy="101" r="2" /></Bench>;
}
function Bridge() {
  return <><ellipse className="room-contact" cx="77" cy="145" rx="70" ry="8" /><path className="room-stone" d="M7 113h137v28H7z" /><path className="room-edge" d="m7 113 12-12h116l9 12z" /><path className="room-truss-shadow" d="m17 119 20-10 20 10 20-10 20 10 20-10 18 10" /><path className="room-metal" d="M24 97h10v16H24zm91 0h10v16h-10z" /><path className="room-bridge" d="M10 92h132M10 98h132M14 92l20-37 21 37 21-37 21 37 21-37 20 37M34 55h84M55 55v37m42-37v37" /><path d="M16 85h123" /></>;
}
function Survey() {
  return <><ellipse className="room-contact" cx="81" cy="150" rx="65" ry="6" /><path className="room-tripod" d="m67 57-30 89m30-89 31 89m-31-89v85" /><path className="room-metal" d="M54 42h28v18H54z" /><rect className="room-accent" x="45" y="30" width="44" height="17" rx="3" /><circle className="room-led" cx="80" cy="38" r="4" /><path className="room-paper" d="M120 30h8v115h-8z" /><path d="M120 42h8m-8 15h8m-8 15h8m-8 15h8m-8 15h8m-8 15h8m-8 15h8" /><path className="room-stone" d="M6 119h18v27H6zm19 9h15v18H25z" /><ellipse className="room-paper" cx="15" cy="119" rx="9" ry="3" /></>;
}
function Scope() {
  return <Bench><rect className="room-metal" x="14" y="45" width="91" height="59" rx="4" /><rect className="room-screen" x="21" y="52" width="58" height="42" rx="2" /><path className="room-scope-grid" d="M21 66h58m-58 14h58M40 52v42m20-42v42" /><path className="room-wave" d="M23 74h8l6-13 8 26 9-23 7 10h16" /><circle cx="91" cy="64" r="5" /><circle cx="91" cy="85" r="4" /><path d="M93 104q10 9 23-2" /><rect className="room-board" x="110" y="77" width="31" height="29" rx="2" /><rect className="room-dark" x="117" y="83" width="12" height="12" /><circle className="room-led" cx="134" cy="100" r="2" /></Bench>;
}
function Solder() {
  return <Bench><rect className="room-metal" x="25" y="10" width="108" height="53" rx="2" />{[0,1,2,3,4,5].map(i=><g key={i}><rect className="room-paper" x={31+i%3*32} y={16+Math.floor(i/3)*22} width="26" height="17" /><path d={`M${39+i%3*32} ${23+Math.floor(i/3)*22}h10`} /></g>)}<rect className="room-dark" x="30" y="83" width="44" height="24" rx="3" /><circle className="room-accent" cx="43" cy="95" r="6" /><path d="M73 95q17 21 26 3" /><path className="room-metal" d="m97 99 19-26 5 4-20 27zM92 106h36" /><path d="m113 70 9-12" /></Bench>;
}
function Vessel() {
  return <><ellipse className="room-contact" cx="79" cy="149" rx="63" ry="7" /><path className="room-pipe" d="M14 14v42h31m60 55h26V54h19" /><path className="room-wire" d="M4 14v51h40" /><path className="room-metal" d="M48 120v25h8v-25m40 0v25h8v-25" /><rect className="room-metal" x="42" y="32" width="69" height="96" rx="22" /><path className="room-glass" d="M54 53h45v52q-22 13-45 0z" /><path className="room-liquid" d="M55 79q12-6 23 0t20 0v24q-21 12-43 0z" /><circle className="room-bubble" cx="68" cy="94" r="3" /><circle className="room-bubble second" cx="87" cy="102" r="4" /><path d="M76 32V18h29" /><circle className="room-paper" cx="116" cy="18" r="13" /><path className="room-gauge" d="m116 18 6-7" /><path d="M45 48h64m-64 65h64" /></>;
}
function Bottles() {
  return <><path className="room-wood" d="M12 71h126v8H12zm10 8v9m105-9v9" />{[28,65,102].map((x,i)=><g key={x}><path className="room-glass" d={`M${x} 29h14v10l5 8v22h-24V47l5-8z`} /><path className={i===1?"room-liquid":"room-accent"} d={`M${x-4} 52h22v16h-22z`} /><rect className="room-dark" x={x-1} y="25" width="16" height="5" /><path className="room-paper-line" d={`M${x+1} 58h10`} /></g>)}<path className="room-pipe" d="M32 107h80v36m-80-36v37" /><circle className="room-metal" cx="112" cy="122" r="7" /><path d="m107 117 10 10m-10 0 10-10" /></>;
}
function Building() {
  return <Bench><path className="room-truss-shadow" d="m40 104 44-17 49 17-22 6z" /><path className="room-paper" d="M29 77h67v27H29z" /><path className="room-stone" d="m96 77 25-14v29l-25 12z" /><path className="room-accent" d="m23 77 33-28 47 28zm33-28 26-12 45 26-24 14z" /><path d="M42 85h12v13H42zm25 0h12v19M105 77v14m9-19v13" /><path className="room-dark" d="M14 106h25m-13 0 2-47 14-26m-2-1 15 1-8 13-12-6z" /><path className="room-lamp-light" d="m40 43-4 58h59L49 42z" /></Bench>;
}
function Materials() {
  return <><path className="room-wood" d="M15 61h120v8H15z" /><path className="room-stone" d="M22 33h27v28H22z" /><path className="room-wood" d="M58 28h27v33H58z" /><path className="room-accent" d="M94 36h27v25H94z" /><path className="room-dark" d="M31 102h72l-8 46H40z" /><path className="room-paper" d="m43 113-9-36 12-3 9 39m5 0V68h12v45m6 0 8-33 12 3-8 32" /><path d="m38 79 11-3M62 72h8m17 12 8 2" /></>;
}
function Robot() {
  return <Bench><path className="room-dark" d="M25 101h63v8H25z" /><g className="room-arm"><path className="room-accent" d="m46 99-7-49 12-5 11 53zM45 43l54-22 6 12-50 24z" /><circle className="room-metal" cx="48" cy="50" r="12" /><circle className="room-dark" cx="48" cy="50" r="5" /><circle className="room-metal" cx="103" cy="27" r="10" /><path className="room-metal" d="m109 26 21 14-4 8-21-13z" /><path d="m128 44 9 3 2 12m-14-10-2 10 9 7" /><circle className="room-led" cx="103" cy="27" r="3" /></g></Bench>;
}
function Conveyor() {
  return <Bench><rect className="room-metal" x="38" y="9" width="86" height="42" rx="3" /><rect className="room-screen" x="45" y="16" width="42" height="26" /><circle className="room-led" cx="107" cy="24" r="3" /><circle cx="107" cy="38" r="4" /><rect className="room-dark" x="13" y="85" width="125" height="20" rx="10" />{[25,46,67,88,109,127].map(x=><circle className="room-metal" key={x} cx={x} cy="95" r="5" />)}<path className="room-metal" d="M89 86V60h34v26h-6V66H95v20z" /><rect className="room-part room-accent" x="39" y="72" width="17" height="13" /><circle className="room-led room-sensor" cx="94" cy="72" r="3" /><circle className="room-gear" cx="23" cy="57" r="14" /><circle className="room-paper" cx="23" cy="57" r="5" /></Bench>;
}
const rooms = {
  it: [Server, Workstation, <><path d="M38 57h31m0-21v42m0-42h35m-35 21h35m-35 21h35" /><rect x="28" y="43" width="20" height="28" /><path d="M31 50h14m-14 7h14m-14 7h14" />{[36,57,78].map(y=><rect key={y} x="104" y={y-6} width="15" height="12" />)}<path className="room-signal" d="M48 57h21V36h35" pathLength="1" /></>],
  civil: [Bridge, Survey, <><path d="M28 75h96M30 70l16-30 16 30 16-30 16 30 16-30 12 30M46 40h64m-64 0v30m32-30v30m32-30v30M28 86h96m-96-5v10m96-10v10" /></>],
  electronics: [Scope, Solder, <><path d="M28 55h15l4-8 7 16 7-16 7 16 4-8h18m0-13v26m7-26v26m0-13h24v27H28V55" /><circle className="room-led" cx="112" cy="55" r="3" /></>],
  chemical: [Vessel, Bottles, <><rect x="50" y="40" width="32" height="35" rx="10" /><path d="M27 30v22h23m32 13h22V44h16M59 75v12m15-12v12m-8-47V28h29" /><circle cx="100" cy="28" r="6" /><path d="m100 28 3-3" /></>],
  architecture: [Building, Materials, <><path d="M28 82V35h25v5H33v42m20-47v17m0 0a17 17 0 0 0 17-17m0 0h10v47h-5V40h-5M28 90h52m-52-4v8m52-8v8M91 78V57h29v21zM87 57l18-16 19 16M96 64h6v8h-6m12-8h6v14M88 86h36" /></>],
  mechatronics: [Robot, Conveyor, <><path d="M31 82h25m-18 0 6-13-7-22 30-13 22 15m-40 20-2-18 20-9 18 13m0-6 13-2 7 10m-20-2 7 10 10-1" /><circle cx="42" cy="49" r="6" /><circle cx="68" cy="38" r="6" /><path d="M31 92h85m-9-19h12v13h-12" /></>],
};

export default function HomeDecoration({ presetId, preview = false }) {
  const room = Object.hasOwn(rooms, presetId) ? rooms[presetId] : null;
  if (!room) return null;
  const [Left, Right, diagram] = room;
  return (
    <div className="home-decoration exhibition-room" data-home-decoration={presetId} data-preview={preview} aria-hidden="true">
      <div className="room-wall room-wall-left" /><div className="room-wall room-wall-right" /><div className="room-floor" />
      <div className="room-light room-light-left" /><div className="room-light room-light-right" />
      <div className="room-track"><i /><i /></div>
      <svg className="room-prop room-prop-left" viewBox="0 0 154 164" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"><Ledge /><Left /></svg>
      <svg className="room-blueprint" viewBox="0 0 154 120" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"><Frame />{diagram}</svg>
      <svg className="room-prop room-prop-right" viewBox="0 0 154 164" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"><Ledge /><Right /></svg>
      <span className="room-plaque">{({it:"SYSTEMS / 01", civil:"STRUCTURES / 02",electronics:"CIRCUITS / 03",chemical:"PROCESS / 04",architecture:"FORM / 05",mechatronics:"MOTION / 06"})[presetId]}</span>
    </div>
  );
}

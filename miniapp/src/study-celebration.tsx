import "./study-celebration.css";

const marks={
  correct:"✓",typo:"✎",retry:"↻",streak:"⚡︎",repair:"✓",
  passed:"✦",perfect:"★",exam:"◆",food:"✧",growth:"↑",collection:"◇",
};
type Mark=keyof typeof marks;

export function StudyMark({kind}:{kind:Mark}){
  return <span className="study-mark" data-kind={kind} aria-hidden="true">
    <span className="study-mark-symbol">{marks[kind]}</span>
    <i/><i/><i/><i/><i/><i/>
  </span>;
}

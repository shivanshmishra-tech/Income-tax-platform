import { memo } from "react";
import { TaxHealthScoreGrade } from "@workspace/api-client-react";

interface HealthScoreRingProps {
  score: number;
  grade: TaxHealthScoreGrade;
}

export const HealthScoreRing = memo(({ score, grade }: HealthScoreRingProps) => {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  let colorClass = "text-red-500";
  if (grade === "Excellent") colorClass = "text-green-500";
  else if (grade === "Good") colorClass = "text-teal-500";
  else if (grade === "Average") colorClass = "text-amber-500";

  return (
    <div className="relative flex items-center justify-center w-32 h-32 mx-auto">
      <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          className="text-muted/30"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className={`${colorClass} transition-all duration-1000 ease-out`}
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold tracking-tighter text-foreground">{score}</span>
        <span className="text-[10px] font-semibold text-muted-foreground uppercase">{grade}</span>
      </div>
    </div>
  );
});

HealthScoreRing.displayName = "HealthScoreRing";

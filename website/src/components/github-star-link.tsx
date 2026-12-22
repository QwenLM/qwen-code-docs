import type React from "react";
import { GitHubIcon } from "nextra/icons";
import cn from "clsx";

export function getProjectStars(projectLink?: string) {
  const count = process.env.NEXT_PUBLIC_QWEN_CODE_STARS;
  if (projectLink !== "https://github.com/QwenLM/qwen-code" || !count || !/^\d+$/.test(count)) {
    return null;
  }
  return Number(count).toLocaleString("en-US");
}

interface GitHubStarLinkProps {
  projectLink: string;
  className?: string;
}

export const GitHubStarLink: React.FC<GitHubStarLinkProps> = ({
  projectLink,
  className,
}) => {
  const stars = getProjectStars(projectLink);

  return (
    <a
      href={projectLink}
      target='_blank'
      rel='noopener noreferrer'
      className={cn(
        "text-sm contrast-more:text-foreground whitespace-nowrap",
        "text-muted-foreground hover:text-foreground",
        "ring-inset transition-colors flex items-center gap-1.5",
        "github-star-link",
        className
      )}
      aria-label='Project repository'
    >
      <GitHubIcon height='24' />
      {stars !== null && (
        <div className='hidden items-center gap-1 text-xs font-medium xl:flex'>
          <span>{stars}</span>
        </div>
      )}
    </a>
  );
};

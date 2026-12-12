import React from "react";
import Link from "next/link";

const BasicCard = ({
  title,
  icon,
  value,
  tag,
  color,
  href,
}: {
  title?: string;
  icon?: React.ReactNode;
  value?: number;
  tag?: string;
  color?: string;
  href?: string;
}) => {
  const content = (
    <div className="px-4 py-3 flex flex-col gap-3">
      <div className="flex justify-between items-center">
        <div className={`${color} bg-opacity-10 rounded-full p-2 flex items-center justify-center`}>
          {icon}
        </div>
      </div>
      <p className="text-[13px] text-gray-500">{title}</p>
      <div className="flex items-end justify-between">
        <div className="text-2xl font-bold leading-8">{value ?? 0}</div>
        {tag ? <span className="text-[11px] text-gray-400">{tag}</span> : null}
      </div>
    </div>
  );

  return (
    <div className="p-2">
      {href ? (
        <Link
          href={href}
          className="block transform hover:scale-105 transition duration-300 shadow-xl rounded-lg bg-white"
        >
          {content}
        </Link>
      ) : (
        <div className="shadow-xl rounded-lg bg-white">{content}</div>
      )}
    </div>
  );
};

export default BasicCard;

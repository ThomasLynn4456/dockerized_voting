const paths = {
    overview: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
    appearance: "M4 4h16v16H4z M4 13h16 M11 4v9 M15 13v7",
    welcome: "M3 4h18v16H3z M3 9h18 M7 16l3-3 2 2 2-2 3 3",
    homeGallery: "M4 7h16v12H4z M8 7V4 M16 7V4 M7 16l4-4 3 3 2-2 2 3",
    candidates: "M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M1 21v-2a7 7 0 0 1 14 0v2 M16 4a4 4 0 0 1 0 8 M18 15a5 5 0 0 1 4 5",
    titles: "M7 3h10v5a5 5 0 0 1-10 0z M7 5H3v2a4 4 0 0 0 5 4 M17 5h4v2a4 4 0 0 1-5 4 M12 13v6 M8 21h8 M10 19h4",
    schedule: "M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M7 14h3 M14 14h3",
    weights: "M3 7h6 M13 7h8 M3 17h10 M17 17h4 M11 4v6 M15 14v6",
    teachers: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4h-3 M14 20v1",
};

export default function DashboardIcon({ panel }) {
    return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={paths[panel]} />
    </svg>;
}

// Session folders are named "log_<yyyy.mm.dd>_<H-mm-ss>_<game version>"; the hour is not
// zero-padded, so plain string order is wrong.
const SESSION = /^log_(\d{4})\.(\d{2})\.(\d{2})_(\d{1,2})-(\d{2})-(\d{2})_/;

function sessionTime(name: string): number | null {
    const match = SESSION.exec(name);
    if (!match) {
        return null;
    }
    const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
    return Date.UTC(year, month - 1, day, hour, minute, second);
}

export function newestSession(names: string[]): string | null {
    let newest: string | null = null;
    let newestTime = -Infinity;
    for (const name of names) {
        const time = sessionTime(name);
        if (time !== null && time > newestTime) {
            newest = name;
            newestTime = time;
        }
    }
    return newest;
}

// Files are named "<session> application_<index>.log"; the highest index is the current one.
const APPLICATION_LOG = /application_(\d+)\.log$/;

export function applicationLogFile(files: string[]): string | null {
    let current: string | null = null;
    let currentIndex = -1;
    for (const file of files) {
        const match = APPLICATION_LOG.exec(file);
        if (match && Number(match[1]) > currentIndex) {
            current = file;
            currentIndex = Number(match[1]);
        }
    }
    return current;
}

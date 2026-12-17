// The executable returned by current_exe can be on a temporary Gatekeeper mount.
use std::{fs, path::{Path, PathBuf}};
use serde::Serialize;

const EXECUTABLE: &str = "Little Brain.app/Contents/MacOS/little-brain";

fn stable_path(current: &Path, applications: &[PathBuf]) -> Result<PathBuf, String> {
    if !current.starts_with("/Volumes") && !current.components().any(|c| c.as_os_str() == "AppTranslocation") {
        return Ok(current.to_owned());
    }
    // A disk image or a different installed version must not replace a working login item.
    let running = fs::read(current).map_err(|e| e.to_string())?;
    for dir in applications {
        let candidate = dir.join(EXECUTABLE);
        if let Ok(installed) = fs::read(&candidate) {
            if installed == running { return Ok(candidate); }
        }
    }
    Err("Move Little Brain to Applications and open it there.".into())
}

#[derive(Serialize)]
#[serde(rename_all = "PascalCase")]
struct Agent<'a> {
    label: &'a str,
    associated_bundle_identifiers: [&'a str; 1],
    program_arguments: [&'a str; 2],
    run_at_load: bool,
}

pub fn configure(home: &Path, enabled: bool) -> Result<(), String> {
    let current = std::env::current_exe().map_err(|e| e.to_string())?;
    write_agent(home, enabled, &current, &[PathBuf::from("/Applications"), home.join("Applications")])
}

fn write_agent(home: &Path, enabled: bool, current: &Path, applications: &[PathBuf]) -> Result<(), String> {
    let dir = home.join("Library/LaunchAgents");
    let file = dir.join("Little Brain.plist");
    if !enabled {
        return match fs::remove_file(file) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        };
    }
    let exe = stable_path(current, applications)?;
    let agent = Agent {
        label: "Little Brain",
        associated_bundle_identifiers: ["com.michaelbrandonfalk.littlebrain"],
        program_arguments: [exe.to_str().ok_or("Invalid login path")?, "--hidden"],
        run_at_load: true,
    };
    let mut bytes = Vec::new();
    plist::to_writer_xml(&mut bytes, &agent).map_err(|e| e.to_string())?;
    if fs::read(&file).ok().as_ref() == Some(&bytes) { return Ok(()); }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut temp = tempfile::NamedTempFile::new_in(dir).map_err(|e| e.to_string())?;
    std::io::Write::write_all(&mut temp, &bytes).map_err(|e| e.to_string())?;
    temp.persist(file).map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn translocated_launch_repairs_agent_and_disable_removes_it() {
        let temp = tempfile::tempdir().unwrap();
        let home = temp.path();
        let current = home.join("AppTranslocation/random/d").join(EXECUTABLE);
        let apps = [home.join("Applications")];
        let installed = apps[0].join(EXECUTABLE);
        for path in [&current, &installed] {
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, b"same build").unwrap();
        }
        write_agent(home, true, &current, &apps).unwrap();
        let file = home.join("Library/LaunchAgents/Little Brain.plist");
        let value = plist::Value::from_file(&file).unwrap();
        let agent = value.as_dictionary().unwrap();
        let args = agent["ProgramArguments"].as_array().unwrap();
        assert_eq!(args[0].as_string(), installed.to_str());
        assert_eq!(args[1].as_string(), Some("--hidden"));
        assert_eq!(agent["RunAtLoad"].as_boolean(), Some(true));
        fs::write(&current, b"different build").unwrap();
        assert!(write_agent(home, true, &current, &apps).is_err());
        assert_eq!(plist::Value::from_file(&file).unwrap(), value);
        write_agent(home, false, &current, &apps).unwrap();
        assert!(!file.exists());
    }
}

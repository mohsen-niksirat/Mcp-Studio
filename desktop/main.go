package main

import (
	"bytes"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
	"time"
)

func isPortOpen(port int) bool {
	conn, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", port), 200*time.Millisecond)
	if err != nil {
		return false
	}
	conn.Close()
	return true
}

func main() {
	port := 4999
	smoke := len(os.Args) == 2 && os.Args[1] == "--smoke-test"
	if smoke {
		l, err := net.Listen("tcp4", "127.0.0.1:0")
		if err != nil {
			os.Exit(1)
		}
		port = l.Addr().(*net.TCPAddr).Port
		l.Close()
	}
	exePath, err := os.Executable()
	if err != nil {
		exePath, _ = filepath.Abs(".")
	}
	baseDir := filepath.Dir(exePath)

	// If running inside desktop or root
	serverScript := filepath.Join(baseDir, "server", "dist", "index.js")
	if _, err := os.Stat(serverScript); os.IsNotExist(err) {
		serverScript = filepath.Join(baseDir, "..", "server", "dist", "index.js")
	}

	var serverCmd *exec.Cmd

	// If server isn't running on port 4999, start it
	if !isPortOpen(port) {
		if _, err := os.Stat(serverScript); err == nil {
			serverCmd = exec.Command("node", serverScript)
			// Hide console window on Windows
			serverCmd.SysProcAttr = &syscall.SysProcAttr{
				HideWindow:    true,
				CreationFlags: 0x08000000, // CREATE_NO_WINDOW
			}
			serverCmd.Dir = filepath.Dir(filepath.Dir(filepath.Dir(serverScript)))
			serverCmd.Env = append(os.Environ(), fmt.Sprintf("PORT=%d", port))
			if smoke {
				serverCmd.Env = append(serverCmd.Env, "MCP_STUDIO_DISABLE_PERSISTENCE=1")
			}
			if err := serverCmd.Start(); err != nil {
				os.Exit(1)
			}
		}
	}

	appURL := fmt.Sprintf("http://127.0.0.1:%d", port)

	// Wait up to 15 seconds for server to be ready
	for i := 0; i < 75; i++ {
		if isPortOpen(port) {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}

	if smoke {
		if serverCmd == nil {
			os.Exit(1)
		}
		ok := check(appURL+"/", "<div id=\"root\"") && check(appURL+"/api/servers", "application/json")
		err := serverCmd.Process.Kill()
		serverCmd.Wait()
		if !ok || err != nil {
			os.Exit(1)
		}
		return
	}
	if !isPortOpen(port) {
		if serverCmd != nil {
			serverCmd.Process.Kill()
		}
		os.Exit(1)
	}
	// Launch in dedicated Window using Edge / Chrome app mode
	launched := false
	if runtime.GOOS == "windows" {
		// Look for Edge or Chrome
		edgePaths := []string{
			`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`,
			`C:\Program Files\Microsoft\Edge\Application\msedge.exe`,
			`C:\Program Files\Google\Chrome\Application\chrome.exe`,
			`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`,
		}

		for _, p := range edgePaths {
			if _, err := os.Stat(p); err == nil {
				cmd := exec.Command(p, fmt.Sprintf("--app=%s", appURL), "--window-size=1360,860", "--new-window")
				_ = cmd.Start()
				launched = true
				break
			}
		}
	}

	// Fallback to default browser
	if !launched {
		openDefaultBrowser(appURL)
	}

	// Keep alive if we spawned the server
	if serverCmd != nil {
		_ = serverCmd.Wait()
	}
}

func openDefaultBrowser(url string) {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		cmd = exec.Command("open", url)
	default:
		cmd = exec.Command("xdg-open", url)
	}
	_ = cmd.Start()
}

func check(url, marker string) bool {
	client := http.Client{Timeout: 3 * time.Second}
	res, err := client.Get(url)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	body, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || res.StatusCode != 200 {
		return false
	}
	if marker == "application/json" {
		return bytes.HasPrefix([]byte(res.Header.Get("Content-Type")), []byte(marker))
	}
	return bytes.Contains(body, []byte(marker))
}

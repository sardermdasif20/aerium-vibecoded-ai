// A double-click launcher for AERIUM on Windows x64.
package main

import (
	"bufio"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

var (
	user32       = syscall.NewLazyDLL("user32.dll")
	shell32      = syscall.NewLazyDLL("shell32.dll")
	kernel32     = syscall.NewLazyDLL("kernel32.dll")
	messageBox   = user32.NewProc("MessageBoxW")
	shellExecute = shell32.NewProc("ShellExecuteW")
	mutex        = kernel32.NewProc("CreateMutexW")
	closeHandle  = kernel32.NewProc("CloseHandle")
)

func message(text string, flags uintptr) uintptr {
	caption, _ := syscall.UTF16PtrFromString("AERIUM")
	value, _ := syscall.UTF16PtrFromString(text)
	result, _, _ := messageBox.Call(0, uintptr(unsafe.Pointer(value)), uintptr(unsafe.Pointer(caption)), flags)
	return result
}

func browser(url string) error {
	verb, _ := syscall.UTF16PtrFromString("open")
	address, _ := syscall.UTF16PtrFromString(url)
	result, _, _ := shellExecute.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(address)), 0, 0, 1)
	if result <= 32 {
		return errors.New("Windows could not open a default browser")
	}
	return nil
}

func start(root string, selfTest bool) error {
	key := fmt.Sprintf("Local\\Aerium-%x", sha256.Sum256([]byte(strings.ToLower(root))))
	name, _ := syscall.UTF16PtrFromString(key)
	handle, _, callErr := mutex.Call(0, 0, uintptr(unsafe.Pointer(name)))
	if handle == 0 {
		return fmt.Errorf("could not create the launcher lock: %w", callErr)
	}
	defer closeHandle.Call(handle)
	if callErr == syscall.Errno(183) {
		if selfTest {
			return errors.New("AERIUM already running")
		}
		message("AERIUM is already running. Use the existing browser tab or the AERIUM launcher window.", 0x40)
		return nil
	}
	profile := filepath.Join(root, "data")
	if err := os.MkdirAll(profile, 0700); err != nil {
		return err
	}
	logPath := filepath.Join(profile, "launcher.log")
	logFile, err := os.Create(logPath)
	if err != nil {
		return err
	}
	defer logFile.Close()
	cmd := exec.Command(filepath.Join(root, "runtime", "python.exe"), "-X", "utf8", filepath.Join(root, "app", "apps", "portable", "serve.py"))
	cmd.Dir = root
	cmd.Env = append(os.Environ(), "AERIUM_PORTABLE_DIR="+root)
	cmd.Stderr = logFile
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	input, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	listener, err := cmd.StdoutPipe()
	if err != nil {
		input.Close()
		return err
	}
	if err = cmd.Start(); err != nil {
		input.Close()
		listener.Close()
		return fmt.Errorf("could not start bundled Python: %w", err)
	}
	exited := make(chan error, 1)
	defer func() {
		input.Close()
		select {
		case <-exited:
		case <-time.After(12 * time.Second):
			cmd.Process.Kill()
			<-exited
		}
	}()
	announcements := make(chan string, 1)
	go func() {
		reader := bufio.NewReader(listener)
		line, _ := reader.ReadString('\n')
		announcements <- strings.TrimSpace(line)
		io.Copy(logFile, reader)
		exited <- cmd.Wait()
		close(exited)
	}()
	var raw string
	select {
	case raw = <-announcements:
	case <-time.After(40 * time.Second):
		return fmt.Errorf("startup timed out. See %s", logPath)
	}
	port, err := strconv.Atoi(raw)
	if err != nil || port < 1 || port > 65535 {
		return fmt.Errorf("the service exited before starting. See %s", logPath)
	}
	url := fmt.Sprintf("http://127.0.0.1:%d", port)
	client := &http.Client{Timeout: 700 * time.Millisecond, Transport: &http.Transport{}}
	deadline := time.Now().Add(20 * time.Second)
	for {
		if time.Now().After(deadline) {
			return fmt.Errorf("the workspace did not become ready. See %s", logPath)
		}
		response, e := client.Get(url + "/api/health")
		if e == nil {
			response.Body.Close()
			if response.StatusCode == 200 {
				break
			}
		}
		select {
		case <-exited:
			return fmt.Errorf("the workspace closed during startup. See %s", logPath)
		case <-time.After(150 * time.Millisecond):
		}
	}
	if selfTest {
		resp, err := client.Get(url + "/")
		if err != nil {
			return err
		}
		resp.Body.Close()
		if resp.StatusCode != 200 {
			return fmt.Errorf("desktop returned HTTP %d", resp.StatusCode)
		}
		return checkModel(url, client)
	}
	// Bring the browser forward after the small launcher window has appeared.
	go func() { time.Sleep(220 * time.Millisecond); browser(url) }()
	for {
		answer := message("AERIUM is running at "+url+"\n\nChoose Yes to reopen the workspace in your browser.\nChoose No to stop AERIUM and close the launcher.", 0x24)
		if answer != 6 {
			return nil
		}
		if err := browser(url); err != nil {
			message(err.Error()+"\n\nOpen "+url+" manually.", 0x30)
		}
	}
}

func checkModel(url string, client *http.Client) error {
	req, err := http.NewRequest("POST", url+"/api/intelligence/chat", strings.NewReader(
		`{"provider":"llamacpp","model":"aerium-local","messages":[{"role":"user","content":"Greet me in one short sentence."}],"max_tokens":24}`))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Aerium-Request", "workspace")
	client.Timeout = 30 * time.Second
	reply, err := client.Do(req)
	if err != nil {
		return err
	}
	defer reply.Body.Close()
	if reply.StatusCode != 200 {
		return fmt.Errorf("AI self-test returned HTTP %d", reply.StatusCode)
	}
	frames := json.NewDecoder(reply.Body)
	text := false
	for {
		var frame struct {
			Type    string
			Text    string
			Message string
		}
		if err := frames.Decode(&frame); err != nil {
			return fmt.Errorf("incomplete AI self-test: %w", err)
		}
		switch frame.Type {
		case "text":
			text = text || strings.TrimSpace(frame.Text) != ""
		case "error":
			return errors.New(frame.Message)
		case "done":
			if text {
				return nil
			}
			return errors.New("bundled model returned no text")
		}
	}
}

func main() {
	selfTest := len(os.Args) == 2 && os.Args[1] == "--self-test"
	executable, err := os.Executable()
	if err == nil {
		root := filepath.Dir(executable)
		err = start(root, selfTest)
		if selfTest {
			result := "PASS: AERIUM launched, served the desktop and streamed from its bundled model"
			if err != nil {
				result = err.Error()
			}
			os.WriteFile(filepath.Join(root, "data", "self-test.txt"), []byte(result+"\n"), 0600)
			if err != nil {
				os.Exit(1)
			}
			return
		}
	}
	if err != nil {
		message("AERIUM could not start.\n\n"+err.Error()+"\n\nExtract the complete ZIP to a writable folder and run AERIUM.exe from there.", 0x10)
	}
}

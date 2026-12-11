"""Synthetic-only native Pi fixture driver; a fixed 26s deadline within JS's 30s bound."""
import codecs
import fcntl
import json
import os
import pty
import re
import select
import signal
import struct
import subprocess
import sys
import termios
import time

extension, profile, binary, scenario, recording = sys.argv[1:]
if scenario not in ('startup', 'confirmation', 'cancel', 'collaboration', 'demos'):
    raise ValueError('Unknown whitelisted smoke scenario')
# Start Pi with a fresh profile and skip the unrelated Radius introduction.
with open(os.path.join(profile, 'settings.json'), 'x', encoding='utf-8') as settings:
    json.dump({'radiusIntroShown': True}, settings)
master, slave = pty.openpty()
fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 100, 0, 0))
env = dict(os.environ, PI_CODING_AGENT_DIR=profile, PI_OFFLINE='1', TERM='xterm-256color')
argv = [binary, '-e', extension, '-e', profile + '/ready.ts', '--no-session',
        '--no-extensions', '--no-skills', '--no-prompt-templates', '--no-themes', '--no-mcp']
p = subprocess.Popen(argv, stdin=slave, stdout=slave, stderr=slave, env=env, cwd=profile)
os.close(slave)
print('CHILD_PID=' + str(p.pid), flush=True)
output = b''
started = time.monotonic()
deadline = started + 26
frames = []
decoder = codecs.getincrementaldecoder('utf-8')()


def abort(_signum, _frame):
    raise RuntimeError('PTY aborted')


signal.signal(signal.SIGTERM, abort)
signal.signal(signal.SIGINT, abort)


def plain(value):
    text = value.decode(errors='replace')
    text = re.sub(r'\x1b\][^\x07]*(?:\x07|\x1b\\)', '', text)
    return re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', text)


def wait_for(value, offset=0):
    global output
    end = min(deadline, time.monotonic() + 6)
    while time.monotonic() < end:
        text = plain(output[offset:])
        if 'Error: No API key' in text or 'Unknown command' in text:
            raise RuntimeError('Fixture command did not route; no credentials will be added')
        if value in text:
            return
        if select.select([master], [], [], .05)[0]:
            try:
                data = os.read(master, 65536)
            except OSError:
                break
            output += data
            decoded = decoder.decode(data)
            if decoded:
                frames.append([round(time.monotonic() - started, 6), 'o', decoded])
        if p.poll() is not None:
            break
    raise RuntimeError('PTY missing checkpoint ' + value + '; tail=' + repr(plain(output[-2400:])))


def send(value):
    offset = len(output)
    os.write(master, value)
    return offset


def command(value, expected):
    offset = send(value.encode() + b'\r')
    wait_for(expected, offset)


try:
    wait_for('A2UI_SMOKE_READY')
    command('/pi-a2ui status', 'no model credentials required by extension')
    print('PASS: startup/status', flush=True)
    if scenario != 'startup':
        command('/a2ui-demo confirmation', 'agent-generated')
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack('HHHH', 24, 40, 0, 0))
        os.kill(p.pid, signal.SIGWINCH)
        frames.append([round(time.monotonic() - started, 6), 'r', '40x24'])
        # Wait for a real narrow repaint before input, not a sleep-based resize claim.
        wait_for('Tab/Shift+Tab', len(output))
        print('PASS: resize', flush=True)
        offset = send(b'\r')
        wait_for('A2UI demo confirmation: action', offset)
        print('PASS: confirmation/action', flush=True)
        command('/a2ui-demo confirmation', 'agent-generated')
        offset = send(b'\x1b')
        wait_for('A2UI demo confirmation: cancelled', offset)
        print('PASS: confirmation/cancel', flush=True)
        command('/pi-a2ui status', 'surfaces confirmation')
        send(b'/a2ui-close\r')
        command('/pi-a2ui status', 'surfaces none')
        offset = send(b'/reload\r')
        # Reload clears startup notifications; observe the host's completion instead.
        wait_for('Reloaded keybindings, extensions,', offset)
        command('/pi-a2ui status', 'surfaces none')
        print('PASS: close/reload/status', flush=True)
    if scenario == 'collaboration':
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 100, 0, 0))
        os.kill(p.pid, signal.SIGWINCH)
        frames.append([round(time.monotonic() - started, 6), 'r', '100x30'])
        command('/a2ui-demo collaboration', 'agent-generated')
        offset = send(b' ')
        wait_for('[x] Linux', offset)
        offset = send(b'\t\x1b[B ')
        wait_for('[x] 24', offset)
        offset = send(b'\t\x1b[B ')
        wait_for('[x] Ні', offset)
        offset = send(b'\t\x1b[200~' + 'Нічні перевірки'.encode() + b'\x1b[201~')
        wait_for('Нічні перевірки', offset)
        offset = send(b'\t\r')
        wait_for('A2UI demo collaboration: action', offset)
        wait_for('clarification_submitted', offset)
        wait_for('Нічні перевірки', offset)
        print('PASS: collaboration/action', flush=True)
        command('/a2ui-demo collaboration', 'agent-generated')
        offset = send(b'\x1b')
        wait_for('A2UI demo collaboration: cancelled', offset)
        print('PASS: collaboration/cancel', flush=True)
    if scenario == 'demos':
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack('HHHH', 30, 80, 0, 0))
        os.kill(p.pid, signal.SIGWINCH)
        command('/a2ui-demo confirmation', 'agent-generated')
        offset = send(b'\x1b[C\r')
        wait_for('A2UI demo confirmation: action', offset)
        wait_for('cancel', offset)
        command('/a2ui-demo configuration', 'Project configuration')
        offset = send(b'\t' * 7 + b'\x1b[C\r')
        wait_for('A2UI demo configuration: action', offset)
        wait_for('cancel', offset)
        print('PASS: grouped buttons', flush=True)
        command('/a2ui-demo configuration', 'Project configuration')
        offset = send(b'x' + b'\t' * 7 + b'\r')
        wait_for('A2UI demo configuration: action', offset)
        wait_for('configure', offset)
        wait_for('"ci": false', offset)
        print('PASS: quick start configuration submit', flush=True)
        command('/a2ui-demo wizard', 'Step 1 of 2')
        offset = send(b'\t\r')
        wait_for('Step 2 of 2', offset)
        offset = send(b'\r')
        wait_for('A2UI demo wizard: action', offset)
        wait_for('finish', offset)
        print('PASS: wizard/step2/finish', flush=True)
        command('/a2ui-demo recovery', 'Recovery: rejected invalid input')
        wait_for('VALIDATION_FAILED')
        offset = send(b'\r')
        wait_for('A2UI demo recovery: action', offset)
        print('PASS: recovery/invalid/valid', flush=True)
        command('/a2ui-demo extended', 'agent-generated')
        # Observe each distinct focus frame; three batched Tabs return to the
        # identical starting frame and Pi legitimately coalesces the repaint.
        offset = send(b'\t')
        wait_for('\u2190/\u2192 adjust', offset)
        offset = send(b'\t')
        wait_for('Type to edit', offset)
        offset = send(b'\t')
        wait_for('\u2190/\u2192 tabs', offset)
        offset = send(b'\x1b[C')
        wait_for('Open dialog', offset)
        offset = send(b'\t\r')
        wait_for('Focus stays inside this dialog', offset)
        offset = send(b'\x1b')
        wait_for('Open dialog', offset)
        offset = send(b'\x1b')
        wait_for('A2UI demo extended: cancelled', offset)
        print('PASS: extended/date/tabs/modal', flush=True)
        command('/a2ui-demo list', '\u2022 First')
        wait_for('/a2ui-close list')
        command('/a2ui-close list', '')
        command('/pi-a2ui status', 'surfaces none')
        print('PASS: list/widget/close', flush=True)
        command('/a2ui-demo dashboard', '/a2ui-close dashboard')
        command('/a2ui-open dashboard', 'Esc close')
        offset = send(b'\x1b')
        wait_for('/a2ui-close dashboard', offset)
        command('/a2ui-close dashboard', '')
        command('/pi-a2ui status', 'surfaces none')
        print('PASS: dashboard/viewer/return/close', flush=True)
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack('HHHH', 12, 40, 0, 0))
        os.kill(p.pid, signal.SIGWINCH)
        command('/a2ui-demo resize', 'PgUp/PgDn scroll')
        offset = send(b'\x1b[6~')
        wait_for('Emoji', offset)
        offset = send(b'\x1b')
        wait_for('A2UI demo resize: cancelled', offset)
        print('PASS: resize/viewer/scroll/close', flush=True)
    with open(profile + '/capture.ansi', 'wb') as capture:
        capture.write(output)
    if recording:
        with open(recording, 'w') as capture:
            capture.write(json.dumps({'version': 2, 'width': 100, 'height': 30,
                                     'timestamp': int(time.time()), 'env': {'TERM': 'xterm-256color'},
                                     'title': 'pi-a2ui synthetic native Pi demo'}) + '\n')
            for frame in frames:
                capture.write(json.dumps(frame) + '\n')
finally:
    p.terminate()
    try:
        p.wait(timeout=1)
    except subprocess.TimeoutExpired:
        p.kill()
        p.wait(timeout=1)
    os.close(master)
    print('PASS: cleanup', flush=True)

const canvas = document.getElementById('webgl-canvas');
const gl = canvas ? (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) : null;

if (!canvas || !gl) {
    console.warn('WebGL indisponible sur la page CV');
} else {
    const vertexShaderSource = `
        attribute vec2 a_position;
        void main() {
            gl_Position = vec4(a_position, 0.0, 1.0);
        }
    `;

    /* Shader CV : ondes fluides contrastées avec dérive autonome + souris */
    const fragmentShaderSource = `
        precision mediump float;
        uniform vec2 u_resolution;
        uniform vec2 u_mouse;
        uniform float u_time;

        float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
                mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
                u.y
            );
        }

        float fbm(vec2 p) {
            float v = 0.0;
            float a = 0.5;
            mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
            for (int i = 0; i < 4; i++) {
                v += a * noise(p);
                p = rot * p * 2.04;
                a *= 0.5;
            }
            return v;
        }

        void main() {
            vec2 uv = gl_FragCoord.xy / max(u_resolution.xy, vec2(1.0));
            vec2 st = uv;
            st.x *= u_resolution.x / max(u_resolution.y, 1.0);

            vec2 mouse = (u_mouse / max(u_resolution.xy, vec2(1.0))) - 0.5;

            float t = u_time * 0.16;
            vec2 autoDrift = vec2(
                sin(t * 0.7) * 0.4 + t * 0.25,
                cos(t * 0.55) * 0.35 - t * 0.16
            );

            vec2 q = vec2(
                fbm(st * 1.3 + autoDrift + vec2(t * 0.45, -t * 0.28)),
                fbm(st * 1.3 - autoDrift * 0.85 + vec2(-t * 0.32, t * 0.4) + 4.2)
            );

            float field = fbm(st * 1.65 + q * 1.85 + autoDrift * 0.55 + mouse * 0.48);

            vec3 voidBg   = vec3(0.02, 0.02, 0.10);
            vec3 indigo   = vec3(0.09, 0.13, 0.44);
            vec3 electric = vec3(0.24, 0.48, 0.88);
            vec3 iceCyan  = vec3(0.68, 0.88, 1.00);

            float m1 = smoothstep(0.18, 0.62, field);
            float m2 = pow(smoothstep(0.45, 0.88, field + q.x * 0.25), 1.6);
            float crest = pow(smoothstep(0.66, 0.96, field + q.y * 0.22), 2.8);

            vec3 col = mix(voidBg, indigo, m1);
            col = mix(col, electric, m2 * 0.82);
            col += iceCyan * crest * 0.68;

            // Vignette large pour garder de la profondeur sur les bords
            float dist = length((uv - 0.5) * vec2(1.05, 0.82));
            float vignette = smoothstep(1.35, 0.2, dist);
            col *= mix(0.45, 1.0, vignette);

            gl_FragColor = vec4(col, 1.0);
        }
    `;

    function compileShader(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.error('Erreur shader CV:', gl.getShaderInfoLog(shader));
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    const vs = compileShader(gl.VERTEX_SHADER, vertexShaderSource);
    const fs = compileShader(gl.FRAGMENT_SHADER, fragmentShaderSource);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    const posLoc = gl.getAttribLocation(program, 'a_position');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');
    const mouseLoc = gl.getUniformLocation(program, 'u_mouse');
    const timeLoc = gl.getUniformLocation(program, 'u_time');

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
        -1, -1,  1, -1, -1,  1,
        -1,  1,  1, -1,  1,  1
    ]), gl.STATIC_DRAW);

    let mouseX = window.innerWidth * 0.5;
    let mouseY = window.innerHeight * 0.5;
    let targetX = mouseX;
    let targetY = mouseY;

    window.addEventListener('mousemove', (e) => {
        targetX = e.clientX;
        targetY = window.innerHeight - e.clientY;
    }, { passive: true });

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.floor(window.innerWidth * dpr));
        const height = Math.max(1, Math.floor(window.innerHeight * dpr));

        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
    }

    window.addEventListener('resize', resize);
    resize();

    function render(now) {
        resize();
        const t = now * 0.001;

        const idleX = window.innerWidth * (0.5 + Math.sin(t * 0.35) * 0.24);
        const idleY = window.innerHeight * (0.5 + Math.cos(t * 0.28) * 0.2);

        const blendedTargetX = targetX * 0.65 + idleX * 0.35;
        const blendedTargetY = targetY * 0.65 + idleY * 0.35;

        mouseX += (blendedTargetX - mouseX) * 0.03;
        mouseY += (blendedTargetY - mouseY) * 0.03;

        gl.useProgram(program);
        gl.enableVertexAttribArray(posLoc);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(resLoc, canvas.width, canvas.height);
        gl.uniform2f(
            mouseLoc,
            mouseX * (canvas.width / Math.max(1, window.innerWidth)),
            mouseY * (canvas.height / Math.max(1, window.innerHeight))
        );
        gl.uniform1f(timeLoc, t);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
        requestAnimationFrame(render);
    }

    requestAnimationFrame(render);
}

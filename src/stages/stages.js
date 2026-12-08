// 10 Continuous Manual Driving Stages + Free Roam Mode (Modo Livre)

export const FREE_ROAM_SPOTS = [
  { id: 'driveway', label: '🏠 Calçada / Guia', x: 10.6, z: 0.0, yaw: -Math.PI / 2, gear: 'N', handbrake: true },
  { id: 'street', label: '🚦 Semáforo', x: 2.2, z: -55, yaw: 0, gear: 'N', handbrake: false },
  { id: 'hill', label: '⛰️ Ladeira (Subida)', x: 2.2, z: -246, yaw: 0, gear: 'N', handbrake: true },
  { id: 'downhill', label: '⬇️ Descida Íngreme', x: 2.2, z: -362, yaw: 0, gear: 'N', handbrake: true },
  { id: 'highway', label: '🛣️ Via Expressa (5ª)', x: 2.2, z: -460, yaw: 0, gear: 'N', handbrake: false },
  { id: 'parking', label: '🅿️ Estacionamento', x: 2.2, z: -855, yaw: 0, gear: 'N', handbrake: false },
];

export const STAGES = [
  {
    id: 0,
    title: 'Saída de Ré na Calçada Descida',
    spawn: { x: 10.6, z: 0.0, yaw: -Math.PI / 2, gear: 'N', handbrake: true },
    beacon: { x: 1.8, z: 0.5, color: 0x22c55e },
    init(state, world) {
      state.crossedCurb = false;
      world.trafficLight1.setState('green');
      world.trafficLight2.setState('red');
      world.trafficLight3.setState('green');
    },
    update(car, state) {
      if (car.onCurb) state.crossedCurb = true;

      if (car.handbrake) {
        return {
          step: '1. Solte o Freio de Mão (Espaço) mantendo o pé no Freio (S)',
          tip: 'A calçada é descida! Segure S (freio) antes de soltar o Espaço para o carro não descer sozinho.',
        };
      }
      if (car.gear !== 'R' && car.x > 4.2) {
        return {
          step: '2. Engate a Ré (R) no mouse',
          tip: 'Pise na Embreagem (Shift), segure o Botão Esquerdo do mouse e puxe para DIREITA + BAIXO (R).',
        };
      }
      if (car.onCurb) {
        return {
          step: '3. Pneu na guia! Controle na Meia-Embreagem!',
          tip: 'Use C, Scroll do Mouse ou Q/E para segurar na zona verde PONTO + leve W para vencer a guia!',
        };
      }
      if (car.x > 3.4) {
        return {
          step: '3. Desça de ré devagar até a pista',
          tip: 'Controle no freio (S) e embreagem. Quando o pneu encostar na guia, use a meia-embreagem!',
        };
      }

      if (car.x <= 3.4 && car.getSpeedKmh() < 12) {
        return {
          completed: true,
          summary: `Você venceu a guia da calçada descida de ré! Morreu ${car.stallsCount}x | Arranhões: ${car.grindsCount}.`,
        };
      }

      return {
        step: '4. Reduza e controle o carro na pista',
        tip: 'Pise na Embreagem (Shift) e no Freio (S) para estabilizar o carro na rua!',
      };
    },
  },

  {
    id: 1,
    title: 'Primeira Saída e Alinhamento',
    spawn: { x: 2.2, z: 0.5, yaw: -Math.PI / 3, gear: 'N', handbrake: false },
    beacon: { x: 2.2, z: -38, color: 0x22c55e },
    init(state, world) {
      state.usedFirst = false;
      world.trafficLight1.setState('green');
    },
    update(car, state) {
      if (car.gear === '1') state.usedFirst = true;

      if (car.z <= -36 && state.usedFirst) {
        return {
          completed: true,
          summary: `Ótima saída em 1ª marcha e alinhamento na faixa! Morreu ${car.stallsCount}x.`,
        };
      }

      if (car.gear !== '1' && car.getSpeedKmh() < 10) {
        return {
          step: '1. Engate a 1ª marcha no mouse',
          tip: 'Pise na Embreagem (Shift), segure Botão Esquerdo e leve o mouse para ESQUERDA + CIMA (1).',
        };
      }

      return {
        step: '2. Alinhe na faixa direita e avance até a marca verde',
        tip: 'Solte a embreagem suavemente na zona PONTO com um pouco de acelerador (W) e esterce com A/D.',
      };
    },
  },

  {
    id: 2,
    title: 'Parada no Semáforo Vermelho',
    spawn: { x: 2.2, z: -40, yaw: 0, gear: '1', handbrake: false },
    beacon: { x: 2.2, z: -83.5, color: 0xfacc15 },
    init(state, world) {
      state.lightPhase = 'approaching';
      state.timer = 0;
      state.stoppedCleanly = false;
      state.putInNeutral = false;
      world.trafficLight1.setState('green');
    },
    update(car, state, world, dt) {
      if (state.lightPhase === 'approaching' && car.z < -48) {
        state.lightPhase = 'yellow';
        state.timer = 1.6;
        world.trafficLight1.setState('yellow');
      } else if (state.lightPhase === 'yellow') {
        state.timer -= dt;
        if (state.timer <= 0) {
          state.lightPhase = 'red';
          world.trafficLight1.setState('red');
        }
      }

      if ((state.lightPhase === 'red' || state.lightPhase === 'yellow') && car.z < -88.5) {
        return {
          step: '⚠️ Você passou a faixa no vermelho! Volte ou reinicie.',
          tip: 'Freie (S) primeiro e aperte a Embreagem (Shift) antes de parar na linha branca.',
        };
      }

      if (state.lightPhase === 'red') {
        const inStopZone = car.z <= -72 && car.z >= -87.8;
        if (inStopZone && car.getSpeedKmh() < 1.2) {
          state.stoppedCleanly = true;
          if (car.gear === 'N') {
            state.putInNeutral = true;
            state.timer += dt;
            if (state.timer >= 3.0) {
              state.lightPhase = 'green';
              world.trafficLight1.setState('green');
              world.setBeacon(2.2, -106, 0x22c55e, true);
            }
          }
        }
      }

      if (state.lightPhase === 'green') {
        if (car.z <= -104) {
          return {
            completed: true,
            summary: `Parada perfeita no semáforo, ponto morto e arrancada no verde! Morreu ${car.stallsCount}x.`,
          };
        }
        return {
          step: '4. Sinal VERDE! Engate 1ª e arranque suavemente',
          tip: 'Embreagem (Shift) → Mouse p/ 1ª → Meia-embreagem + W e cruze o semáforo!',
        };
      }

      if (state.stoppedCleanly && !state.putInNeutral) {
        return {
          step: '2. Carro parado! Coloque em Neutro (N)',
          tip: 'Com o botão esquerdo do mouse, traga a alavanca para o meio (N). O sinal vai abrir!',
        };
      }

      if (state.putInNeutral) {
        const rem = Math.max(0, 3.0 - state.timer).toFixed(1);
        return {
          step: `3. Aguarde o sinal abrir (${rem}s)...`,
          tip: 'Mantenha o pé no freio (S) e prepare-se para engatar a 1ª!',
        };
      }

      return {
        step: '1. O semáforo vai fechar! Reduza e pare antes da faixa branca',
        tip: 'Freie (S) primeiro e aperte a Embreagem (Shift) antes de quase parar para o motor não morrer!',
      };
    },
  },

  {
    id: 3,
    title: 'Troca de Marchas na Avenida (1ª → 2ª → 3ª)',
    spawn: { x: 2.2, z: -106, yaw: 0, gear: '1', handbrake: false },
    beacon: { x: 2.2, z: -206, color: 0x38bdf8 },
    init(state, world) {
      state.reached2nd = false;
      state.reached3rd = false;
      world.trafficLight1.setState('green');
      world.trafficLight2.setState('red');
    },
    update(car, state) {
      const kmh = car.getSpeedKmh();
      if (car.gear === '2' && kmh > 18) state.reached2nd = true;
      if (car.gear === '3' && kmh > 36 && state.reached2nd) state.reached3rd = true;

      if (car.z <= -204 && state.reached3rd) {
        return {
          completed: true,
          summary: `Excelente sequência 1ª → 2ª → 3ª! Arranhões: ${car.grindsCount} | Morreu: ${car.stallsCount}x.`,
        };
      }

      if (!state.reached2nd) {
        if (car.rpm > 2800 || kmh > 20) {
          return {
            step: '1. Hora de passar para 2ª marcha!',
            tip: 'Solte o W, pise na Embreagem (Shift), puxe o mouse reto para BAIXO (2ª) e solte!',
          };
        }
        return {
          step: '1. Acelere em 1ª até ~22 km/h (3000 RPM)',
          tip: 'Acelere firme (W) com a embreagem totalmente solta (0%) para ganhar embalo!',
        };
      }

      if (!state.reached3rd) {
        if (car.rpm > 2800 || kmh > 38) {
          return {
            step: '2. Hora de passar para 3ª marcha!',
            tip: 'Solte W, pise em Shift, traga ao Neutro, vá para o MEIO e suba para 3ª!',
          };
        }
        return {
          step: '2. Boa 2ª! Acelere até ~40 km/h para engatar a 3ª',
          tip: 'Com a embreagem solta (0%), a 2ª puxa forte até 45+ km/h.',
        };
      }

      return {
        step: '3. Cruzeiro em 3ª marcha até o fim da avenida (~50 km/h)!',
        tip: 'Mantenha o carro na faixa direita até passar a marca azul.',
      };
    },
  },

  {
    id: 4,
    title: 'Controle na Ladeira (Subida)',
    spawn: { x: 2.2, z: -214, yaw: 0, gear: '2', handbrake: false },
    beacon: { x: 2.2, z: -252, color: 0xfacc15 },
    init(state, world) {
      state.stoppedOnHill = false;
      state.waitTimer = 0;
      state.green = false;
      state.stopZ = null;
      state.rolledBackTooFar = false;
      world.trafficLight2.setState('red');
    },
    update(car, state, world, dt) {
      const kmh = car.getSpeedKmh();

      if (!state.stoppedOnHill) {
        if (car.z <= -240 && car.z >= -256 && kmh < 1.2) {
          state.stoppedOnHill = true;
          state.stopZ = car.z;
          state.waitTimer = 2.5;
        } else if (car.z < -258) {
          return {
            step: '⚠️ Passou do sinal na ladeira! Reinicie a fase.',
            tip: 'Pare antes da faixa branca no meio da subida.',
          };
        } else {
          return {
            step: '1. Suba a ladeira e pare no semáforo vermelho',
            tip: 'Pise no Freio (S) + Embreagem (Shift) para parar suavemente na subida.',
          };
        }
      }

      if (!state.green) {
        state.waitTimer -= dt;
        if (state.waitTimer <= 0) {
          state.green = true;
          world.trafficLight2.setState('green');
          world.setBeacon(2.2, -290, 0x22c55e, true);
        }
        return {
          step: '2. Parado na subida! Puxe o Freio de Mão (Espaço) e engate 1ª',
          tip: 'Use Espaço (Freio de Mão) para o carro não voltar enquanto acha o ponto da embreagem!',
        };
      }

      if (state.stopZ !== null && car.z > state.stopZ + 1.5) {
        state.rolledBackTooFar = true;
      }

      if (car.z <= -288) {
        const extra = state.rolledBackTooFar
          ? ' (Atenção: o carro voltou um pouco — tente usar o Freio de Mão!)'
          : ' Sem deixar voltar!';
        return {
          completed: true,
          summary: `Arrancada na ladeira concluída!${extra} Morreu ${car.stallsCount}x.`,
        };
      }

      if (car.handbrake) {
        return {
          step: '3. Sinal VERDE! Segure C (ponto) + acelere (W), depois solte Espaço',
          tip: 'Em 1ª: dê W (~2000 RPM), segure C (ou Scroll em ~50%) e aperte Espaço para subir firme!',
        };
      }

      return {
        step: '3. Suba firme até o topo da ladeira!',
        tip: 'Mantenha aceleração constante em 1ª ou 2ª até passar a marca verde no topo.',
      };
    },
  },

  {
    id: 5,
    title: 'Lombada e Redução de Marcha (3ª → 2ª)',
    spawn: { x: 2.2, z: -294, yaw: 0, gear: '3', handbrake: false },
    beacon: { x: 2.2, z: -346, color: 0xfacc15 },
    init(state, world) {
      state.downshifted = false;
      world.trafficLight2.setState('green');
    },
    update(car, state) {
      if (car.gear === '2' || car.gear === '1') state.downshifted = true;

      if (car.z <= -344) {
        const speedOk = car.lombadaMaxSpeed <= 24;
        return {
          completed: true,
          summary: speedOk
            ? `Lombada superada com suavidade (${Math.round(car.lombadaMaxSpeed)} km/h) em marcha reduzida!`
            : `Passou um pouco rápido na lombada (${Math.round(car.lombadaMaxSpeed)} km/h) — da próxima reduza para ≤ 20 km/h!`,
        };
      }

      if (car.z > -318) {
        return {
          step: '1. Lombada à frente! Freie (S) e reduza para 2ª marcha',
          tip: 'Diminua para menos de 20 km/h, pise em Shift e puxe para 2ª antes das faixas amarelas.',
        };
      }

      return {
        step: '2. Cruze a lombada devagar e siga até o pórtico da descida',
        tip: 'Mantenha 2ª marcha — logo à frente começa uma descida íngreme!',
      };
    },
  },

  {
    id: 6,
    title: 'Descida Íngreme no Freio Motor (2ª Marcha)',
    spawn: { x: 2.2, z: -348, yaw: 0, gear: '2', handbrake: false },
    beacon: { x: 2.2, z: -452, color: 0x22c55e },
    init(state) {
      state.coastedNeutral = false;
      state.maxDownhillSpeed = 0;
    },
    update(car, state) {
      const kmh = car.getSpeedKmh();
      if (car.z < -360 && car.z > -440) {
        if (car.gear === 'N') state.coastedNeutral = true;
        if (kmh > state.maxDownhillSpeed) state.maxDownhillSpeed = kmh;
      }

      if (car.z <= -450) {
        const note = state.coastedNeutral
          ? ' Atenção: nunca desça ladeira na banguela (Neutro)!'
          : ` Freio motor usado corretamente (máx. ${Math.round(state.maxDownhillSpeed)} km/h)!`;
        return {
          completed: true,
          summary: `Descida controlada com segurança!${note}`,
        };
      }

      if (car.gear === 'N') {
        return {
          step: '⚠️ Perigo! Não desça na banguela (Neutro)! Engate a 2ª!',
          tip: 'Na descida, mantenha a 2ª marcha engatada e solte o acelerador para o motor segurar o carro.',
        };
      }

      if (kmh > 48) {
        return {
          step: '⚠️ Muito rápido na descida! Dê toques no Freio (S)',
          tip: 'Mantenha abaixo de 45 km/h usando 2ª marcha + toques suaves no freio.',
        };
      }

      return {
        step: 'Desça a ladeira usando Freio Motor em 2ª marcha (≤ 45 km/h)',
        tip: 'Tire o pé do W e deixe a 2ª segurar o embalo; complemente com toques leves no freio (S).',
      };
    },
  },

  {
    id: 7,
    title: 'Via Expressa: 4ª e 5ª Marcha (100 km/h)',
    spawn: { x: 2.2, z: -456, yaw: 0, gear: '2', handbrake: false },
    beacon: { x: 2.2, z: -724, color: 0x38bdf8 },
    init(state, world) {
      state.reached4th = false;
      state.reached5th = false;
      state.hit90 = false;
      state.topSpeed = 0;
      world.trafficLight3.setState('green');
    },
    update(car, state) {
      const kmh = car.getSpeedKmh();
      if (kmh > state.topSpeed) state.topSpeed = kmh;
      if (car.gear === '4' && kmh >= 55) state.reached4th = true;
      if (car.gear === '5' && kmh >= 75) state.reached5th = true;
      if (car.gear === '5' && kmh >= 90) state.hit90 = true;

      if (car.z <= -720 && state.reached5th && state.hit90) {
        return {
          completed: true,
          summary: `Mandou muito na Via Expressa! Velocidade máx: ${Math.round(state.topSpeed)} km/h em 5ª marcha!`,
        };
      }

      if (car.z <= -720 && !state.hit90) {
        return {
          step: '⚠️ Chegou ao fim da expressa sem atingir 90 km/h em 5ª! Reinicie.',
          tip: 'Solte totalmente a embreagem (0%) e troque 2ª → 3ª → 4ª → 5ª acelerando firme (W).',
        };
      }

      if (!state.reached4th) {
        return {
          step: '1. Acelere forte: 2ª → 3ª → 4ª marcha!',
          tip: 'Troque por volta de 3500–4500 RPM: 3ª (~50 km/h), depois 4ª (~75 km/h).',
        };
      }

      if (!state.reached5th) {
        return {
          step: '2. Engate a 5ª marcha (Direita + Cima no mouse)!',
          tip: 'Pise em Shift, leve ao meio, empurre para DIREITA + CIMA (5ª) e acelere firme!',
        };
      }

      return {
        step: `3. Cruzeiro em 5ª marcha! Atinja ≥ 90 km/h (atual: ${Math.round(kmh)} km/h)`,
        tip: 'Mantenha o volante firme na faixa direita até o fim da reta azul!',
      };
    },
  },

  {
    id: 8,
    title: 'Frenagem da Expressa e Semáforo',
    spawn: { x: 2.2, z: -725, yaw: 0, gear: '4', handbrake: false },
    beacon: { x: 2.2, z: -798, color: 0xfacc15 },
    init(state, world) {
      state.lightPhase = 'approaching';
      state.timer = 0;
      state.stoppedCleanly = false;
      state.putInNeutral = false;
      world.trafficLight3.setState('yellow');
    },
    update(car, state, world, dt) {
      if (state.lightPhase === 'approaching') {
        state.timer += dt;
        if (state.timer >= 1.5) {
          state.lightPhase = 'red';
          state.timer = 0;
          world.trafficLight3.setState('red');
        }
      }

      if (state.lightPhase === 'red' && car.z < -803.5) {
        return {
          step: '⚠️ Passou a faixa no vermelho! Reinicie a fase.',
          tip: 'Vindo rápido da expressa, comece a frear (S) cedo e aperte Shift antes de parar.',
        };
      }

      if (state.lightPhase === 'red') {
        const inStopZone = car.z <= -785 && car.z >= -802.8;
        if (inStopZone && car.getSpeedKmh() < 1.2) {
          state.stoppedCleanly = true;
          if (car.gear === 'N') {
            state.putInNeutral = true;
            state.timer += dt;
            if (state.timer >= 2.8) {
              state.lightPhase = 'green';
              world.trafficLight3.setState('green');
              world.setBeacon(2.2, -825, 0x22c55e, true);
            }
          }
        }
      }

      if (state.lightPhase === 'green') {
        if (car.z <= -822) {
          return {
            completed: true,
            summary: `Frenagem progressiva e arrancada no verde impecáveis! Morreu ${car.stallsCount}x.`,
          };
        }
        return {
          step: '3. Sinal VERDE! Engate 1ª e siga para o estacionamento',
          tip: 'Pise em Shift → 1ª no mouse → solte no ponto + W!',
        };
      }

      if (state.stoppedCleanly && !state.putInNeutral) {
        return {
          step: '2. Parou bem! Coloque em Neutro (N) enquanto aguarda',
          tip: 'Mova a alavanca para o centro (N) e aguarde o sinal abrir.',
        };
      }

      if (state.putInNeutral) {
        const rem = Math.max(0, 2.8 - state.timer).toFixed(1);
        return {
          step: `Aguarde o sinal verde (${rem}s)...`,
          tip: 'Deixe o pé pronto no freio e prepare a 1ª marcha!',
        };
      }

      return {
        step: '1. Semáforo fechando! Freie progressivamente e pare antes da faixa',
        tip: 'Aperte Freio (S) com firmeza e pise na Embreagem (Shift) antes de cair abaixo de 15 km/h!',
      };
    },
  },

  {
    id: 9,
    title: 'Estacionamento Final (Vaga)',
    spawn: { x: 2.2, z: -832, yaw: 0, gear: '1', handbrake: false },
    beacon: { x: 2.3, z: -892, color: 0x38bdf8 },
    init(state, world) {
      world.trafficLight3.setState('green');
    },
    update(car) {
      const inBay = Math.abs(car.x - 2.3) < 1.35 && Math.abs(car.z - -892) < 2.8;

      if (inBay && car.getSpeedKmh() < 0.8 && car.gear === 'N' && car.handbrake) {
        return {
          completed: true,
          summary: `🏆 PARABÉNS! Você dominou todas as 10 fases do câmbio manual! Morreu ${car.stallsCount}x na fase final.`,
        };
      }

      if (inBay) {
        return {
          step: '2. Dentro da vaga! Pare, coloque em Neutro (N) e puxe o Freio de Mão (Espaço)',
          tip: 'Zere a velocidade (S), traga a alavanca pro centro (N) e aperte Espaço!',
        };
      }

      return {
        step: '1. Aproxime devagar e estacione dentro da vaga azul',
        tip: 'Vá em 1ª marcha controlando no ponto de embreagem e freio (S) até alinhar no retângulo.',
      };
    },
  },
];

/**
 * Live telemetry & tips for Free Roam Mode (Modo Livre).
 */
export function updateFreeRoam(car, world, elapsed) {
  // Auto-cycle all 3 traffic lights realistically (7s green, 2s yellow, 6s red = 15s cycle)
  const phase = elapsed % 15;
  const lightState = phase < 7 ? 'green' : phase < 9 ? 'yellow' : 'red';
  world.trafficLight1.setState(lightState);
  world.trafficLight2.setState(((elapsed + 5) % 15) < 7 ? 'green' : ((elapsed + 5) % 15) < 9 ? 'yellow' : 'red');
  world.trafficLight3.setState(((elapsed + 10) % 15) < 7 ? 'green' : ((elapsed + 10) % 15) < 9 ? 'yellow' : 'red');

  const kmh = Math.round(car.getSpeedKmh());

  if (car.onCurb) {
    return {
      step: '🛣️ Modo Livre — Pneu na Guia da Calçada!',
      tip: 'Treine vencer a guia usando meia-embreagem (C, Scroll ou Q/E) + leve acelerador (W).',
    };
  }
  if (car.slopePercent >= 6) {
    return {
      step: `🛣️ Modo Livre — Subida (+${car.slopePercent}%)`,
      tip: 'Use 1ª ou 2ª marcha. Se parar na ladeira, puxe o Freio de Mão (Espaço) para sair sem voltar!',
    };
  }
  if (car.slopePercent <= -6) {
    return {
      step: `🛣️ Modo Livre — Descida (${car.slopePercent}%)`,
      tip: car.gear === 'N'
        ? 'Evite descer em Neutro! Engate 2ª ou 3ª para usar o freio motor.'
        : 'Ótimo! O freio motor ajuda a segurar o carro sem esquentar os freios.',
    };
  }
  if (car.rpm > 4500 && car.gear !== '5' && car.gear !== 'N' && car.gear !== 'R') {
    return {
      step: `🛣️ Modo Livre — Giro alto (${Math.round(car.rpm)} RPM)!`,
      tip: 'Pise em Shift e suba a marcha no mouse para ganhar mais velocidade com economia!',
    };
  }

  return {
    step: `🛣️ Modo Livre — ${kmh} km/h · Marcha ${car.gear} · ${Math.round(car.rpm)} RPM`,
    tip: 'Dirija livremente pelos 950m de mapa ou use os botões de Teleporte à esquerda para treinar qualquer situação!',
  };
}

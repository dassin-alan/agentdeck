"""Versioned allow-list for the local extension bundle and its required checks."""
RELEASE='R14.5'
_BASE=dict(quota='R13.1',refresh='R13.0',router='R13.1',recovery='R13.1',stats='2.9',
           prism='R8',work='R12.3',done='R12.3',agy='R10',worker='R11.2',checkpoint='2.9')
_FIX=dict(_BASE,quota='R13.2',router='R13.2',recovery='R13.2',work='R13.2',done='R13.2')
_VERSIONS={'R13.1':_BASE,'R13.2':_FIX,'R14.0':dict(_FIX,tasks='R14.0'),
           'R14.1':dict(_FIX,tasks='R14.1',work='R14.1',done='R14.1')}
_VERSIONS['R14.2']=dict(_VERSIONS['R14.1'],tasks='R14.2',quota='R14.2',router='R14.2',recovery='R14.2',worker='R14.2')
_VERSIONS['R14.2.1']=dict(_VERSIONS['R14.2'],quota='R14.2.1',router='R14.2.1',recovery='R14.2.1',worker='R14.2.1')
_VERSIONS['R14.2.2']=dict(_VERSIONS['R14.2.1'],done='R14.2.2')
_VERSIONS['R14.3']=dict(_VERSIONS['R14.2.2'],**dict.fromkeys(('tasks','done','work','quota','worker','router','recovery','checkpoint'),'R14.3'))
_VERSIONS['R14.3.1']=dict(_VERSIONS['R14.3'],**dict.fromkeys(('done','work','quota','router'),'R14.3.1'))
_VERSIONS['R14.4']=dict(_VERSIONS['R14.3.1'],quota='R14.4',router='R14.4',agy='R14.4')
_VERSIONS['R14.4.1']=dict(_VERSIONS['R14.4'],**dict.fromkeys(('tasks','done','work','quota','router','agy'),'R14.4.1'))
_VERSIONS['R14.5']=dict(_VERSIONS['R14.4.1'],**dict.fromkeys(('tasks','done','work','quota','router','agy'),'R14.5'))
TASK_TREE=_VERSIONS[RELEASE].get('tasks') not in (None,'R14.0')
def plugins(version):
    return _VERSIONS[version].copy()

HAS_TASKS='tasks' in plugins(RELEASE)
FLAGS=['work','done','stats','prism','quota','refresh']+(['tasks'] if HAS_TASKS else [])
SUITES=('test_quota_refresh.mjs','test_thread_stats.mjs','test_extensions.cjs','safety.cjs',
        'sync.cjs','journal.cjs','transition.cjs','worker.cjs','r112.cjs','r12.cjs','r13.cjs',
        'center.cjs','q132.cjs','tree.cjs')+(('tasks.cjs','r142.cjs','board142.cjs','idle1421.cjs','handoff143.cjs','quota143.cjs','motion143.cjs','flow143.cjs','fair143.cjs','perf143.cjs','fix1431.cjs','preview1431.cjs','upgrade144.cjs','panel144.cjs','regress1441.cjs','timeline145.cjs','dashboard145.cjs','board145.cjs','panel145.cjs') if HAS_TASKS else ())+('isolated Electron',)

def validate(registry):
    ids={p['id']:p['rev'] for p in registry}
    if len(ids)!=len(registry) or ids!=plugins(RELEASE) or not set(FLAGS)<=ids.keys():
        raise ValueError('unexpected extension manifest for '+RELEASE)
    for item in registry:
        if not item.get('checks') or any(not marker for marker in item['checks'].values()):
            raise ValueError('missing module check '+item['id'])
        if item['id'] in FLAGS and not item.get('ui'):
            raise ValueError('missing toggle target '+item['id'])

def valid_tests(results):
    return (isinstance(results,list) and tuple(x.get('name') for x in results)==SUITES
            and all(x.get('exit')==0 and x.get('result') for x in results))

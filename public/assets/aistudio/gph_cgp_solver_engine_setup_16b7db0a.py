"""
PyPI Setup Manifest for gph-cgp-solver-engine
Governed under Gazi Pollob Hussain IP Governance Protocol
"""

from setuptools import setup, find_packages

setup(
    name="gph-cgp-solver-engine",
    version="1.0.0",
    author="Gazi Pollob Hussain",
    author_email="aikovenv@gmail.com, ownitbyme@gmail.com, getsetgo2me@gmail.com",
    description="Single IP Preserved CGP Hessian Spectral Analysis & Differential Trajectory Solver Engine under Gazi Pollob Hussain IP Governance.",
    long_description="""
    # GPH CGP Differential Solver Engine Library
    
    Governed under Gazi Pollob Hussain Intellectual Property Protocol: `H_gph(θ)::CGP-DIFFERENTIAL-SOLVER`.
    
    ### Author Contacts:
    - **Emails**: aikovenv@gmail.com, ownitbyme@gmail.com, getsetgo2me@gmail.com
    - **Phones**: +8801974309970, +8801751505904
    
    Provides full n x n Hessian matrix eigenvalue decomposition, dual linear and non-linear (curvature-damped hyperbolic tangent) ODE solvers, async conductive search orchestration, and SHA-256 cryptographic provenance logging.
    """,
    long_description_content_type="text/markdown",
    license="Proprietary - Intellectual Property Exclusively Reserved by Gazi Pollob Hussain",
    keywords=["gazi-pollob-hussain", "H_gph", "cgp", "hessian-eigenvalues", "differential-solver"],
    python_requires=">=3.10",
    py_modules=["gph_cgp_solver_engine"],
    install_requires=[
        "numpy>=1.26.0,<2.0.0",
        "scipy>=1.11.0,<2.0.0",
    ],
    classifiers=[
        "Development Status :: 5 - Production/Stable",
        "Intended Audience :: Science/Research",
        "License :: Other/Proprietary License",
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
        "Programming Language :: Python :: 3.12",
        "Topic :: Scientific/Engineering :: Mathematics",
    ],
)

class WorkflowOrchestrator {
    constructor() {
        this.canvas = document.getElementById('workflow-canvas');
        this.connectionsSvg = document.getElementById('connections-svg');
        this.nodes = new Map();
        this.connections = [];
        this.selectedNode = null;
        this.isDragging = false;
        this.isConnecting = false;
        this.connectionStart = null;
        this.dragOffset = { x: 0, y: 0 };
        this.nodeCounter = 0;
        
        this.initializeEventListeners();
        this.initializeExistingNodes();
        this.setupSVGArrowMarker();
        this.drawConnections();
        this.initializeAgentOverlay();
    }

    initializeEventListeners() {
        // Canvas events
        this.canvas.addEventListener('click', this.handleCanvasClick.bind(this));
        this.canvas.addEventListener('dragover', this.handleDragOver.bind(this));
        this.canvas.addEventListener('drop', this.handleDrop.bind(this));

        // Library item drag events
        document.querySelectorAll('.action-item, .playbook-item, .script-item').forEach(item => {
            item.addEventListener('dragstart', this.handleDragStart.bind(this));
        });

        // Modal events
        document.getElementById('save-config').addEventListener('click', this.saveNodeConfig.bind(this));
        document.getElementById('cancel-config').addEventListener('click', this.closeModal.bind(this));
        document.querySelector('.modal-close').addEventListener('click', this.closeModal.bind(this));

        // Toolbar events
        document.querySelector('[title="Clear Canvas"]').addEventListener('click', this.clearCanvas.bind(this));
        document.querySelector('[title="Zoom In"]').addEventListener('click', () => this.zoom(1.2));
        document.querySelector('[title="Zoom Out"]').addEventListener('click', () => this.zoom(0.8));
        document.querySelector('[title="Fit to Screen"]').addEventListener('click', this.fitToScreen.bind(this));

        // Workflow action buttons
        document.querySelector('.btn-primary').addEventListener('click', this.runWorkflow.bind(this));
        document.querySelector('.btn-secondary').addEventListener('click', this.saveWorkflow.bind(this));

        // Keyboard events
        document.addEventListener('keydown', this.handleKeydown.bind(this));
    }

    initializeExistingNodes() {
        // Register existing nodes in the canvas
        const existingNodes = this.canvas.querySelectorAll('.workflow-node');
        existingNodes.forEach(nodeElement => {
            this.registerNode(nodeElement);
        });
    }

    registerNode(nodeElement) {
        const nodeId = nodeElement.dataset.nodeId;
        this.nodes.set(nodeId, {
            element: nodeElement,
            type: this.getNodeType(nodeElement),
            config: this.getNodeConfig(nodeElement)
        });

        // Add event listeners
        nodeElement.addEventListener('mousedown', this.handleNodeMouseDown.bind(this));
        nodeElement.addEventListener('click', this.handleNodeClick.bind(this));
        nodeElement.addEventListener('dblclick', this.handleNodeDoubleClick.bind(this));

        // Add connection point events
        const outputs = nodeElement.querySelectorAll('.node-output');
        const inputs = nodeElement.querySelectorAll('.node-input');

        outputs.forEach(output => {
            output.addEventListener('mousedown', this.startConnection.bind(this));
        });

        inputs.forEach(input => {
            input.addEventListener('mouseup', this.endConnection.bind(this));
        });
    }

    getNodeType(nodeElement) {
        if (nodeElement.classList.contains('start-node')) return 'start';
        if (nodeElement.classList.contains('end-node')) return 'end';
        if (nodeElement.classList.contains('check-node')) return 'check';
        if (nodeElement.classList.contains('condition-node')) return 'condition';
        if (nodeElement.classList.contains('action-node')) return 'action';
        return 'unknown';
    }

    getNodeConfig(nodeElement) {
        return {
            name: nodeElement.querySelector('.node-label')?.textContent || 'Unnamed Node',
            position: {
                x: parseInt(nodeElement.style.left),
                y: parseInt(nodeElement.style.top)
            }
        };
    }

    handleDragStart(e) {
        const actionType = e.target.closest('[data-action], [data-playbook], [data-script]');
        if (actionType) {
            e.dataTransfer.setData('text/plain', JSON.stringify({
                type: actionType.dataset.action || actionType.dataset.playbook || actionType.dataset.script,
                category: actionType.classList.contains('action-item') ? 'action' : 
                         actionType.classList.contains('playbook-item') ? 'playbook' : 'script',
                label: actionType.textContent.trim()
            }));
        }
    }

    handleDragOver(e) {
        e.preventDefault();
        this.canvas.classList.add('drag-over');
    }

    handleDrop(e) {
        e.preventDefault();
        this.canvas.classList.remove('drag-over');

        try {
            const data = JSON.parse(e.dataTransfer.getData('text/plain'));
            const rect = this.canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            this.createNode(data, x, y);
        } catch (error) {
            console.error('Error parsing drop data:', error);
        }
    }

    createNode(data, x, y) {
        this.nodeCounter++;
        const nodeId = `node-${this.nodeCounter}`;
        
        const nodeElement = document.createElement('div');
        nodeElement.className = `workflow-node ${data.category}-node`;
        nodeElement.dataset.nodeId = nodeId;
        nodeElement.style.left = `${x}px`;
        nodeElement.style.top = `${y}px`;

        nodeElement.innerHTML = `
            <div class="node-input" data-input="main"></div>
            <div class="node-content">
                <div class="node-label">${data.label}</div>
            </div>
            <div class="node-output" data-output="main"></div>
        `;

        this.canvas.appendChild(nodeElement);
        this.registerNode(nodeElement);

        // Auto-open configuration modal for new nodes
        setTimeout(() => {
            this.openNodeConfig(nodeElement);
        }, 100);
    }

    handleNodeMouseDown(e) {
        if (e.target.classList.contains('node-output') || e.target.classList.contains('node-input')) {
            return; // Let connection handling take over
        }

        this.isDragging = true;
        this.selectedNode = e.currentTarget;
        
        const rect = this.selectedNode.getBoundingClientRect();
        const canvasRect = this.canvas.getBoundingClientRect();
        
        this.dragOffset = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };

        this.selectedNode.classList.add('selected');
        
        document.addEventListener('mousemove', this.handleNodeDrag.bind(this));
        document.addEventListener('mouseup', this.handleNodeDragEnd.bind(this));
        
        e.preventDefault();
    }

    handleNodeDrag(e) {
        if (!this.isDragging || !this.selectedNode) return;

        const canvasRect = this.canvas.getBoundingClientRect();
        const x = e.clientX - canvasRect.left - this.dragOffset.x;
        const y = e.clientY - canvasRect.top - this.dragOffset.y;

        this.selectedNode.style.left = `${Math.max(0, x)}px`;
        this.selectedNode.style.top = `${Math.max(0, y)}px`;

        this.drawConnections();
    }

    handleNodeDragEnd(e) {
        if (this.isDragging && this.selectedNode) {
            this.selectedNode.classList.remove('selected');
            this.isDragging = false;
            this.selectedNode = null;
        }

        document.removeEventListener('mousemove', this.handleNodeDrag.bind(this));
        document.removeEventListener('mouseup', this.handleNodeDragEnd.bind(this));
    }

    handleNodeClick(e) {
        e.stopPropagation();
        
        // Clear previous selections
        document.querySelectorAll('.workflow-node.selected').forEach(node => {
            node.classList.remove('selected');
        });
        
        e.currentTarget.classList.add('selected');
        this.selectedNode = e.currentTarget;
    }

    handleNodeDoubleClick(e) {
        e.stopPropagation();
        this.openNodeConfig(e.currentTarget);
    }

    handleCanvasClick(e) {
        if (e.target === this.canvas) {
            // Clear all selections
            document.querySelectorAll('.workflow-node.selected').forEach(node => {
                node.classList.remove('selected');
            });
            this.selectedNode = null;
        }
    }

    startConnection(e) {
        e.stopPropagation();
        this.isConnecting = true;
        this.connectionStart = {
            node: e.target.closest('.workflow-node'),
            output: e.target.dataset.output
        };
        
        document.addEventListener('mousemove', this.handleConnectionDrag.bind(this));
        document.addEventListener('mouseup', this.cancelConnection.bind(this));
    }

    handleConnectionDrag(e) {
        // Visual feedback for connection dragging could be added here
    }

    endConnection(e) {
        if (!this.isConnecting || !this.connectionStart) return;

        const targetNode = e.target.closest('.workflow-node');
        const targetInput = e.target.dataset.input;

        if (targetNode && targetInput && targetNode !== this.connectionStart.node) {
            this.createConnection(this.connectionStart, {
                node: targetNode,
                input: targetInput
            });
        }

        this.cancelConnection();
    }

    cancelConnection() {
        this.isConnecting = false;
        this.connectionStart = null;
        document.removeEventListener('mousemove', this.handleConnectionDrag.bind(this));
        document.removeEventListener('mouseup', this.cancelConnection.bind(this));
    }

    createConnection(start, end) {
        const connection = {
            id: `connection-${Date.now()}`,
            from: {
                nodeId: start.node.dataset.nodeId,
                output: start.output
            },
            to: {
                nodeId: end.node.dataset.nodeId,
                input: end.input
            }
        };

        this.connections.push(connection);
        this.drawConnections();
    }

    setupSVGArrowMarker() {
        const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
        const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
        
        marker.setAttribute('id', 'arrowhead');
        marker.setAttribute('markerWidth', '10');
        marker.setAttribute('markerHeight', '7');
        marker.setAttribute('refX', '9');
        marker.setAttribute('refY', '3.5');
        marker.setAttribute('orient', 'auto');
        
        const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        polygon.setAttribute('points', '0 0, 10 3.5, 0 7');
        polygon.setAttribute('fill', '#6366f1');
        
        marker.appendChild(polygon);
        defs.appendChild(marker);
        this.connectionsSvg.appendChild(defs);
    }

    drawConnections() {
        // Clear existing connections
        const existingPaths = this.connectionsSvg.querySelectorAll('.connection-line');
        existingPaths.forEach(path => path.remove());

        this.connections.forEach(connection => {
            const fromNode = document.querySelector(`[data-node-id="${connection.from.nodeId}"]`);
            const toNode = document.querySelector(`[data-node-id="${connection.to.nodeId}"]`);

            if (fromNode && toNode) {
                const fromRect = fromNode.getBoundingClientRect();
                const toRect = toNode.getBoundingClientRect();
                const canvasRect = this.canvas.getBoundingClientRect();

                const fromX = fromRect.left - canvasRect.left + fromRect.width / 2;
                const fromY = fromRect.bottom - canvasRect.top;
                const toX = toRect.left - canvasRect.left + toRect.width / 2;
                const toY = toRect.top - canvasRect.top;

                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                const d = this.createCurvePath(fromX, fromY, toX, toY);
                
                path.setAttribute('d', d);
                path.setAttribute('class', 'connection-line');
                
                this.connectionsSvg.appendChild(path);
            }
        });
    }

    createCurvePath(x1, y1, x2, y2) {
        const midY = (y1 + y2) / 2;
        return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
    }

    openNodeConfig(nodeElement) {
        const modal = document.getElementById('node-config-modal');
        const nodeNameInput = document.getElementById('node-name');
        const nodeDescriptionInput = document.getElementById('node-description');
        
        const currentName = nodeElement.querySelector('.node-label').textContent;
        nodeNameInput.value = currentName;
        
        modal.classList.add('active');
        modal.dataset.configNodeId = nodeElement.dataset.nodeId;
    }

    saveNodeConfig() {
        const modal = document.getElementById('node-config-modal');
        const nodeId = modal.dataset.configNodeId;
        const nodeName = document.getElementById('node-name').value;
        
        const nodeElement = document.querySelector(`[data-node-id="${nodeId}"]`);
        if (nodeElement) {
            const labelElement = nodeElement.querySelector('.node-label');
            if (labelElement) {
                labelElement.textContent = nodeName;
            }
        }
        
        this.closeModal();
    }

    closeModal() {
        const modal = document.getElementById('node-config-modal');
        modal.classList.remove('active');
    }

    clearCanvas() {
        if (confirm('Are you sure you want to clear the entire workflow?')) {
            const userNodes = this.canvas.querySelectorAll('.workflow-node:not([data-node-id="start"]):not([data-node-id="end"])');
            userNodes.forEach(node => node.remove());
            
            this.connections = [];
            this.drawConnections();
            this.nodeCounter = 0;
        }
    }

    zoom(factor) {
        const canvas = this.canvas;
        const currentScale = canvas.style.transform.match(/scale\(([^)]+)\)/);
        const currentScaleValue = currentScale ? parseFloat(currentScale[1]) : 1;
        const newScale = Math.max(0.5, Math.min(2, currentScaleValue * factor));
        
        canvas.style.transform = `scale(${newScale})`;
        canvas.style.transformOrigin = 'top left';
    }

    fitToScreen() {
        this.canvas.style.transform = 'scale(1)';
        this.canvas.scrollTop = 0;
        this.canvas.scrollLeft = 0;
    }

    async runWorkflow() {
        const startNode = document.querySelector('[data-node-id="start"]');
        if (!startNode) {
            alert('No start node found!');
            return;
        }

        // Simulate workflow execution
        await this.executeNode(startNode);
    }

    async executeNode(nodeElement) {
        nodeElement.classList.add('node-executing');
        
        // Simulate execution time
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        nodeElement.classList.remove('node-executing');
        
        // Find next nodes and execute them
        const nodeId = nodeElement.dataset.nodeId;
        const nextConnections = this.connections.filter(conn => conn.from.nodeId === nodeId);
        
        for (const connection of nextConnections) {
            const nextNode = document.querySelector(`[data-node-id="${connection.to.nodeId}"]`);
            if (nextNode && !nextNode.classList.contains('end-node')) {
                await this.executeNode(nextNode);
            }
        }
    }

    saveWorkflow() {
        const workflowData = {
            nodes: Array.from(this.nodes.entries()).map(([id, node]) => ({
                id,
                type: node.type,
                config: node.config,
                position: {
                    x: parseInt(node.element.style.left),
                    y: parseInt(node.element.style.top)
                }
            })),
            connections: this.connections
        };

        // For demo purposes, save to localStorage
        localStorage.setItem('falcon-workflow', JSON.stringify(workflowData));
        
        // Show success message
        this.showNotification('Workflow saved successfully!', 'success');
    }

    loadWorkflow() {
        const saved = localStorage.getItem('falcon-workflow');
        if (saved) {
            const workflowData = JSON.parse(saved);
            
            // Clear current workflow
            this.clearCanvas();
            
            // Recreate nodes
            workflowData.nodes.forEach(nodeData => {
                if (nodeData.id !== 'start' && nodeData.id !== 'end') {
                    this.createNodeFromData(nodeData);
                }
            });
            
            // Recreate connections
            this.connections = workflowData.connections;
            this.drawConnections();
        }
    }

    showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.textContent = message;
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 24px;
            background: ${type === 'success' ? '#10b981' : '#6366f1'};
            color: white;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            z-index: 10000;
            animation: slideIn 0.3s ease;
        `;

        document.body.appendChild(notification);

        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
    }

    handleKeydown(e) {
        if (e.key === 'Delete' && this.selectedNode) {
            if (this.selectedNode.dataset.nodeId !== 'start' && this.selectedNode.dataset.nodeId !== 'end') {
                const nodeId = this.selectedNode.dataset.nodeId;
                
                // Remove connections
                this.connections = this.connections.filter(conn => 
                    conn.from.nodeId !== nodeId && conn.to.nodeId !== nodeId
                );
                
                // Remove node
                this.selectedNode.remove();
                this.nodes.delete(nodeId);
                this.selectedNode = null;
                
                this.drawConnections();
            }
        }
    }

    // Agent Overlay Methods
    initializeAgentOverlay() {
        this.agentOverlay = document.getElementById('agentOverlay');
        this.selectedActions = new Set();
        
        // Event listeners for agent overlay
        document.getElementById('openAgentOverlay').addEventListener('click', this.openAgentOverlay.bind(this));
        document.getElementById('closeAgentOverlay').addEventListener('click', this.closeAgentOverlay.bind(this));
        
        // Mode switching
        document.querySelectorAll('.mode-tab').forEach(tab => {
            tab.addEventListener('click', this.switchMode.bind(this));
        });
        
        // Action chips
        document.querySelectorAll('.action-chip').forEach(chip => {
            chip.addEventListener('click', this.toggleActionChip.bind(this));
        });
        
        // Form actions
        document.getElementById('generateWorkflow').addEventListener('click', this.generateWorkflow.bind(this));
        document.getElementById('uploadPlaybook').addEventListener('click', this.uploadPlaybook.bind(this));
        document.getElementById('startManual').addEventListener('click', this.startManualMode.bind(this));
        
        // Quick start options
        document.querySelectorAll('.quick-option').forEach(option => {
            option.addEventListener('click', this.selectTemplate.bind(this));
        });
        
        // Close overlay when clicking outside
        this.agentOverlay.addEventListener('click', (e) => {
            if (e.target === this.agentOverlay) {
                this.closeAgentOverlay();
            }
        });
    }

    openAgentOverlay() {
        this.agentOverlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    closeAgentOverlay() {
        this.agentOverlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    switchMode(e) {
        const mode = e.target.dataset.mode;
        
        // Update tabs
        document.querySelectorAll('.mode-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        e.target.classList.add('active');
        
        // Update content
        document.querySelectorAll('.mode-content').forEach(content => {
            content.classList.remove('active');
        });
        
        if (mode === 'agent') {
            document.getElementById('agentMode').classList.add('active');
        } else {
            document.getElementById('selfServeMode').classList.add('active');
        }
    }

    toggleActionChip(e) {
        const chip = e.target;
        const action = chip.dataset.action;
        
        if (chip.classList.contains('selected')) {
            chip.classList.remove('selected');
            this.selectedActions.delete(action);
        } else {
            chip.classList.add('selected');
            this.selectedActions.add(action);
            
            // Add to the appropriate textarea
            this.addActionToTextarea(action);
        }
    }

    addActionToTextarea(action) {
        const specificActionsTextarea = document.getElementById('specificActions');
        const currentValue = specificActionsTextarea.value;
        
        if (currentValue) {
            specificActionsTextarea.value = currentValue + ', ' + action;
        } else {
            specificActionsTextarea.value = action;
        }
    }

    async generateWorkflow() {
        console.log('Generate Workflow clicked - checking configuration...');
        
        const workflowIntent = document.getElementById('workflowIntent').value;
        const specificActions = document.getElementById('specificActions').value;
        const customRequirements = document.getElementById('customRequirements').value;
        
        if (!workflowIntent.trim()) {
            this.showNotification('Please describe your workflow intent', 'warning');
            return;
        }
        
        // Check if Azure AI agent is configured
        if (!window.azureAIAgent || !window.azureAIAgent.isConfigured()) {
            this.showNotification('Please configure Azure AI Foundry first to use AI workflow generation.', 'warning');
            
            // Open the AI configuration section
            const configSection = document.querySelector('.ai-config-section');
            const configToggle = document.querySelector('#toggleAIConfig');
            if (configSection && configToggle && !configSection.classList.contains('active')) {
                configToggle.click();
            }
            return;
        }
        
        // Show loading state
        const generateBtn = document.getElementById('generateWorkflow');
        const originalText = generateBtn.innerHTML;
        generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating with AI...';
        generateBtn.disabled = true;
        
        try {
            // Use Azure AI Foundry agent to generate workflow
            const workflowData = await window.azureAIAgent.generateWorkflow(
                workflowIntent, 
                specificActions || '', 
                customRequirements || ''
            );
            
            if (workflowData) {
                // Clear existing workflow
                this.clearCanvas();
                
                // Create nodes from AI-generated data
                this.createWorkflowFromAIData(workflowData);
                
                this.showNotification(`✅ AI-generated workflow "${workflowData.name}" created successfully!`, 'success');
                this.closeAgentOverlay();
            } else {
                // Fallback to simulation if AI fails
                await this.simulateWorkflowGeneration(workflowIntent, specificActions, customRequirements);
                this.showNotification('Workflow generated using fallback method.', 'success');
                this.closeAgentOverlay();
            }
            
        } catch (error) {
            console.error('AI workflow generation error:', error);
            
            try {
                // Fallback to simulation
                await this.simulateWorkflowGeneration(workflowIntent, specificActions, customRequirements);
                this.showNotification('Workflow generated using fallback method.', 'warning');
                this.closeAgentOverlay();
            } catch (fallbackError) {
                this.showNotification('Failed to generate workflow. Please try again.', 'error');
            }
        } finally {
            generateBtn.innerHTML = originalText;
            generateBtn.disabled = window.azureAIAgent && window.azureAIAgent.isConfigured ? false : true;
        }
    }
    
    createWorkflowFromAIData(workflowData) {
        const nodeMap = new Map();
        
        // Create nodes first
        if (workflowData.nodes) {
            workflowData.nodes.forEach(nodeData => {
                const position = nodeData.position || { x: 200, y: 100 };
                const nodeElement = this.createNodeFromAIData(nodeData, position);
                nodeMap.set(nodeData.id, nodeElement);
            });
        }
        
        // Create connections
        if (workflowData.connections) {
            workflowData.connections.forEach(connection => {
                const fromNode = nodeMap.get(connection.from);
                const toNode = nodeMap.get(connection.to);
                
                if (fromNode && toNode) {
                    this.connections.push({
                        from: fromNode.dataset.nodeId,
                        to: toNode.dataset.nodeId
                    });
                }
            });
            
            // Redraw connections
            this.drawConnections();
        }
    }
    
    createNodeFromAIData(nodeData, position) {
        const nodeId = `node-${++this.nodeCounter}`;
        
        // Map AI node types to our action types
        const typeMapping = {
            'ping': 'network-test',
            'snmp': 'snmp-query', 
            'lenel': 'lenel-check',
            'oob': 'oob-test',
            'email': 'notification',
            'ticket': 'ticket-creation',
            'script': 'custom-script',
            'condition': 'decision',
            'delay': 'delay'
        };
        
        const actionType = typeMapping[nodeData.type] || 'custom-script';
        const title = nodeData.title || `${nodeData.type} Action`;
        
        // Create node element
        const nodeElement = document.createElement('div');
        nodeElement.className = 'workflow-node';
        nodeElement.dataset.nodeId = nodeId;
        nodeElement.dataset.actionType = actionType;
        nodeElement.style.left = `${position.x}px`;
        nodeElement.style.top = `${position.y}px`;
        
        nodeElement.innerHTML = `
            <div class="node-content">
                <div class="node-header">
                    <span class="node-title">${title}</span>
                    <button class="delete-btn" title="Delete Node">×</button>
                </div>
                <div class="node-body">
                    <div class="node-label">${title}</div>
                    <div class="connection-points">
                        <div class="input-point" title="Input"></div>
                        <div class="output-point" title="Output"></div>
                    </div>
                </div>
            </div>
        `;
        
        // Add to canvas and register
        this.canvas.appendChild(nodeElement);
        this.registerNode(nodeElement);
        
        return nodeElement;
    }

    async simulateWorkflowGeneration(intent, actions, requirements) {
        // Simulate processing time
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Clear existing workflow
        this.clearCanvas();
        
        // Generate nodes based on input
        const nodes = this.parseAndCreateNodes(intent, actions, requirements);
        
        // Position and create nodes
        let yPosition = 100;
        const xCenter = this.canvas.clientWidth / 2 - 80;
        
        for (let i = 0; i < nodes.length; i++) {
            const nodeData = nodes[i];
            const position = { x: xCenter, y: yPosition };
            
            this.createNodeFromData(nodeData, position);
            yPosition += 120;
        }
        
        // Auto-connect nodes
        this.autoConnectGeneratedNodes();
    }

    parseAndCreateNodes(intent, actions, requirements) {
        const nodes = [];
        
        // Always start with a Start node
        nodes.push({ type: 'start', label: 'Start', icon: '▶' });
        
        // Parse actions and create appropriate nodes
        if (actions.toLowerCase().includes('oob')) {
            nodes.push({ type: 'check', label: 'Run OOB test', icon: '🔧' });
        }
        
        if (actions.toLowerCase().includes('lenel')) {
            nodes.push({ type: 'check', label: 'Lenel Test', icon: '🔐' });
        }
        
        if (actions.toLowerCase().includes('snmp')) {
            nodes.push({ type: 'check', label: 'SNMP Availability', icon: '📊' });
        }
        
        // Add condition node if there are multiple checks
        if (nodes.length > 2) {
            nodes.push({ type: 'condition', label: 'If Condition', icon: '❓' });
        }
        
        // Add actions based on requirements
        if (requirements.toLowerCase().includes('email')) {
            nodes.push({ type: 'action', label: 'Send email', icon: '📧' });
        }
        
        if (requirements.toLowerCase().includes('ticket')) {
            nodes.push({ type: 'action', label: 'Get status like creating ticket or extract data from device', icon: '🎫' });
        }
        
        // Always end with an End node
        nodes.push({ type: 'end', label: 'End', icon: '⏹' });
        
        return nodes;
    }

    createNodeFromData(nodeData, position) {
        const nodeId = `node-${this.nodeCounter++}`;
        const nodeElement = this.createNodeElement(nodeData.type, nodeData.label, nodeData.icon);
        
        nodeElement.style.left = position.x + 'px';
        nodeElement.style.top = position.y + 'px';
        nodeElement.id = nodeId;
        
        this.canvas.appendChild(nodeElement);
        this.nodes.set(nodeId, {
            element: nodeElement,
            type: nodeData.type,
            data: { label: nodeData.label }
        });
        
        this.attachNodeEvents(nodeElement);
        
        return nodeElement;
    }

    createNodeElement(type, label, icon) {
        const node = document.createElement('div');
        node.className = `workflow-node ${type}-node`;
        
        node.innerHTML = `
            <div class="node-input"></div>
            <div class="node-content">
                <div class="node-icon">${icon}</div>
                <div class="node-label">${label}</div>
            </div>
            <div class="node-output"></div>
        `;
        
        return node;
    }

    autoConnectGeneratedNodes() {
        const nodeElements = Array.from(this.canvas.querySelectorAll('.workflow-node'));
        
        for (let i = 0; i < nodeElements.length - 1; i++) {
            const fromNode = nodeElements[i];
            const toNode = nodeElements[i + 1];
            
            this.createConnection(fromNode.id, toNode.id);
        }
        
        this.drawConnections();
    }

    uploadPlaybook() {
        // Create file input
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,.yaml,.yml';
        
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                this.processUploadedPlaybook(file);
            }
        });
        
        fileInput.click();
    }

    async processUploadedPlaybook(file) {
        try {
            const content = await file.text();
            let playbookData;
            
            if (file.name.endsWith('.json')) {
                playbookData = JSON.parse(content);
            } else {
                // Basic YAML parsing (you might want to use a proper YAML parser)
                this.showNotification('YAML playbooks will be supported in a future update', 'info');
                return;
            }
            
            this.loadPlaybookToWorkflow(playbookData);
            this.showNotification('Playbook uploaded successfully!', 'success');
            this.closeAgentOverlay();
        } catch (error) {
            this.showNotification('Failed to process playbook file', 'error');
        }
    }

    loadPlaybookToWorkflow(playbookData) {
        // Implementation for loading playbook data into workflow
        // This would parse the playbook structure and create appropriate nodes
        console.log('Loading playbook:', playbookData);
    }

    startManualMode() {
        this.closeAgentOverlay();
        this.showNotification('Manual mode activated. Drag components from the library to build your workflow.', 'info');
    }

    selectTemplate(e) {
        const template = e.currentTarget.dataset.template;
        
        // Remove selection from other templates
        document.querySelectorAll('.quick-option').forEach(option => {
            option.classList.remove('selected');
        });
        e.currentTarget.classList.add('selected');
        
        // Load template workflow
        this.loadTemplate(template);
    }

    loadTemplate(template) {
        this.clearCanvas();
        
        const templates = {
            monitoring: [
                { type: 'start', label: 'Start', icon: '▶' },
                { type: 'check', label: 'Check Device Uptime', icon: '📊' },
                { type: 'condition', label: 'If Condition', icon: '❓' },
                { type: 'action', label: 'Send email', icon: '📧' },
                { type: 'end', label: 'End', icon: '⏹' }
            ],
            incident: [
                { type: 'start', label: 'Start', icon: '▶' },
                { type: 'check', label: 'Preliminary Check 1', icon: '🔍' },
                { type: 'check', label: 'Preliminary Check 2', icon: '🔍' },
                { type: 'condition', label: 'If Condition', icon: '❓' },
                { type: 'action', label: 'Get status like creating ticket or extract data from device', icon: '🎫' },
                { type: 'end', label: 'End', icon: '⏹' }
            ],
            maintenance: [
                { type: 'start', label: 'Start', icon: '▶' },
                { type: 'action', label: 'Run an action or script/ playbook', icon: '🔧' },
                { type: 'action', label: 'Get status like creating ticket or extract data from device', icon: '📋' },
                { type: 'end', label: 'End', icon: '⏹' }
            ],
            blank: []
        };
        
        const templateNodes = templates[template] || [];
        
        let yPosition = 100;
        const xCenter = this.canvas.clientWidth / 2 - 80;
        
        templateNodes.forEach((nodeData, index) => {
            const position = { x: xCenter, y: yPosition };
            this.createNodeFromData(nodeData, position);
            yPosition += 120;
        });
        
        if (templateNodes.length > 1) {
            this.autoConnectGeneratedNodes();
        }
        
        this.closeAgentOverlay();
        this.showNotification(`${template.charAt(0).toUpperCase() + template.slice(1)} template loaded!`, 'success');
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : type === 'warning' ? 'exclamation-triangle' : 'info-circle'}"></i>
            <span>${message}</span>
        `;
        
        // Add to page
        document.body.appendChild(notification);
        
        // Show notification
        setTimeout(() => notification.classList.add('show'), 100);
        
        // Remove notification
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
}

// CSS Animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); }
        to { transform: translateX(0); }
    }
    
    @keyframes slideOut {
        from { transform: translateX(0); }
        to { transform: translateX(100%); }
    }
`;
document.head.appendChild(style);

// Azure AI Foundry Integration Class
class AzureAIFoundryAgent {
    constructor() {
        this.endpoint = '';
        this.apiKey = '';
        this.modelName = '';
        this.isConfigured = false;
        this.isConnected = false;
        
        this.initializeConfigInterface();
        this.loadConfigFromStorage();
    }
    
    initializeConfigInterface() {
        // Toggle configuration panel
        const toggleConfig = document.getElementById('toggleConfig');
        const configContent = document.getElementById('configContent');
        
        if (toggleConfig && configContent) {
            toggleConfig.addEventListener('click', () => {
                const isCollapsed = configContent.classList.contains('collapsed');
                configContent.classList.toggle('collapsed');
                toggleConfig.classList.toggle('collapsed');
                
                const icon = toggleConfig.querySelector('i');
                icon.className = isCollapsed ? 'fas fa-chevron-down' : 'fas fa-chevron-up';
            });
        }
        
        // Password toggle
        const toggleApiKey = document.getElementById('toggleApiKey');
        const apiKeyInput = document.getElementById('azureApiKey');
        
        if (toggleApiKey && apiKeyInput) {
            toggleApiKey.addEventListener('click', () => {
                const isPassword = apiKeyInput.type === 'password';
                apiKeyInput.type = isPassword ? 'text' : 'password';
                toggleApiKey.innerHTML = isPassword ? '<i class="fas fa-eye-slash"></i>' : '<i class="fas fa-eye"></i>';
            });
        }
        
        // Configuration buttons
        const testConnection = document.getElementById('testConnection');
        const saveConfig = document.getElementById('saveConfig');
        const loadFromStorage = document.getElementById('loadFromStorage');
        
        if (testConnection) testConnection.addEventListener('click', () => this.testConnection());
        if (saveConfig) saveConfig.addEventListener('click', () => this.saveConfiguration());
        if (loadFromStorage) loadFromStorage.addEventListener('click', () => this.loadConfigFromStorage());
        
        // Real-time validation
        const inputs = ['azureEndpoint', 'azureApiKey', 'azureModel'];
        inputs.forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('input', () => this.validateConfiguration());
            }
        });
    }
    
    validateConfiguration() {
        console.log('Validating Azure AI configuration...');
        
        const endpoint = document.getElementById('azureEndpoint')?.value || '';
        const apiKey = document.getElementById('azureApiKey')?.value || '';
        const modelName = document.getElementById('azureModel')?.value || '';
        
        console.log('Configuration check:', {
            endpoint: endpoint ? `${endpoint.substring(0, 30)}...` : 'empty',
            apiKey: apiKey ? `${apiKey.substring(0, 8)}...` : 'empty',
            modelName: modelName || 'empty'
        });
        
        const isValid = this.isValidUrl(endpoint) && apiKey.length > 10 && modelName.length > 0;
        
        console.log('Validation result:', isValid);
        
        const configStatus = document.getElementById('configStatus');
        if (configStatus) {
            configStatus.className = 'config-status ' + (isValid ? 'success' : 'warning');
            configStatus.innerHTML = isValid 
                ? '<i class="fas fa-check-circle"></i><span>Configuration looks good! Click "Test Connection" to verify.</span>'
                : '<i class="fas fa-exclamation-triangle"></i><span>Please fill in all required fields with valid values.</span>';
        }
        
        // Update button states
        const testBtn = document.getElementById('testConnection');
        const saveBtn = document.getElementById('saveConfig');
        const generateBtn = document.getElementById('generateWorkflow');
        
        if (testBtn) testBtn.disabled = !isValid;
        if (saveBtn) saveBtn.disabled = !isValid;
        
        // Enable/disable the Generate Workflow button based on validation
        if (generateBtn) {
            console.log('Updating Generate Workflow button:', isValid ? 'enabled' : 'disabled');
            generateBtn.disabled = !isValid;
            generateBtn.classList.toggle('disabled', !isValid);
            
            if (isValid) {
                generateBtn.innerHTML = '<i class="fas fa-magic"></i> Generate Workflow with AI';
                generateBtn.title = 'Generate an AI-powered workflow';
            } else {
                generateBtn.innerHTML = '<i class="fas fa-magic"></i> Configure AI First';
                generateBtn.title = 'Please configure Azure AI Foundry first';
            }
        } else {
            console.error('Generate Workflow button not found!');
        }
        
        return isValid;
    }
    
    isValidUrl(string) {
        try {
            const url = new URL(string);
            return url.protocol === 'https:' && string.includes('ai.azure.com');
        } catch (_) {
            return false;
        }
    }
    
    async testConnection() {
        if (!this.validateConfiguration()) {
            this.showNotification('Please fix configuration errors first.', 'error');
            return;
        }
        
        const testBtn = document.getElementById('testConnection');
        const originalText = testBtn.innerHTML;
        
        // Show loading state
        testBtn.classList.add('loading');
        testBtn.disabled = true;
        
        try {
            const endpoint = document.getElementById('azureEndpoint').value;
            const apiKey = document.getElementById('azureApiKey').value;
            const modelName = document.getElementById('azureModel').value;
            
            // Test with a simple prompt
            const response = await this.callAzureAI(endpoint, apiKey, modelName, 'Hello, can you help me test this connection?');
            
            if (response && response.choices && response.choices[0]) {
                this.isConnected = true;
                this.updateConfigStatus('success', 'Connection successful! Azure AI Foundry agent is ready.');
                this.showNotification('✅ Successfully connected to Azure AI Foundry!', 'success');
                
                // Auto-save successful configuration
                this.saveConfiguration();
            } else {
                throw new Error('Invalid response format');
            }
            
        } catch (error) {
            this.isConnected = false;
            this.updateConfigStatus('error', `Connection failed: ${error.message}`);
            this.showNotification('❌ Connection failed. Please check your credentials.', 'error');
            console.error('Azure AI Foundry connection error:', error);
        } finally {
            testBtn.classList.remove('loading');
            testBtn.disabled = false;
            testBtn.innerHTML = originalText;
        }
    }
    
    async callAzureAI(endpoint, apiKey, modelName, prompt, systemPrompt = null) {
        const url = `${endpoint.replace(/\/$/, '')}/openai/deployments/${modelName}/chat/completions?api-version=2024-02-15-preview`;
        
        const messages = [];
        if (systemPrompt) {
            messages.push({
                role: "system",
                content: systemPrompt
            });
        }
        messages.push({
            role: "user",
            content: prompt
        });
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'api-key': apiKey
            },
            body: JSON.stringify({
                messages: messages,
                max_tokens: 1000,
                temperature: 0.7,
                top_p: 0.95,
                frequency_penalty: 0,
                presence_penalty: 0
            })
        });
        
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`);
        }
        
        return await response.json();
    }
    
    saveConfiguration() {
        const endpoint = document.getElementById('azureEndpoint').value;
        const apiKey = document.getElementById('azureApiKey').value;
        const modelName = document.getElementById('azureModel').value;
        
        if (!this.validateConfiguration()) {
            this.showNotification('Please fix configuration errors before saving.', 'error');
            return;
        }
        
        const config = {
            endpoint,
            apiKey,
            modelName,
            savedAt: new Date().toISOString()
        };
        
        try {
            localStorage.setItem('azureAIFoundryConfig', JSON.stringify(config));
            this.endpoint = endpoint;
            this.apiKey = apiKey;
            this.modelName = modelName;
            this.isConfigured = true;
            
            this.showNotification('✅ Configuration saved successfully!', 'success');
            this.updateConfigStatus('success', 'Configuration saved. Your Azure AI Foundry agent is ready to use.');
            
            // Enable agent mode if it was disabled
            this.enableAgentMode();
            
        } catch (error) {
            this.showNotification('❌ Failed to save configuration.', 'error');
            console.error('Save configuration error:', error);
        }
    }
    
    loadConfigFromStorage() {
        try {
            const savedConfig = localStorage.getItem('azureAIFoundryConfig');
            if (savedConfig) {
                const config = JSON.parse(savedConfig);
                
                document.getElementById('azureEndpoint').value = config.endpoint || '';
                document.getElementById('azureApiKey').value = config.apiKey || '';
                document.getElementById('azureModel').value = config.modelName || 'gpt-4';
                
                this.endpoint = config.endpoint;
                this.apiKey = config.apiKey;
                this.modelName = config.modelName;
                this.isConfigured = true;
                
                this.validateConfiguration();
                this.showNotification('✅ Configuration loaded from storage.', 'success');
                
                // Show when it was saved
                const savedDate = new Date(config.savedAt).toLocaleString();
                this.updateConfigStatus('success', `Configuration loaded (saved: ${savedDate})`);
            } else {
                this.showNotification('No saved configuration found.', 'info');
            }
        } catch (error) {
            this.showNotification('❌ Failed to load configuration.', 'error');
            console.error('Load configuration error:', error);
        }
    }
    
    updateConfigStatus(type, message) {
        const configStatus = document.getElementById('configStatus');
        if (configStatus) {
            const icons = {
                success: 'fas fa-check-circle',
                error: 'fas fa-exclamation-circle',
                warning: 'fas fa-exclamation-triangle',
                info: 'fas fa-info-circle'
            };
            
            configStatus.className = `config-status ${type}`;
            configStatus.innerHTML = `<i class="${icons[type]}"></i><span>${message}</span>`;
        }
    }
    
    enableAgentMode() {
        // Enable the Generate Workflow button if it exists
        const generateBtn = document.getElementById('generateWorkflow');
        if (generateBtn) {
            generateBtn.disabled = false;
            generateBtn.classList.remove('disabled');
            generateBtn.innerHTML = '<i class="fas fa-magic"></i> Generate Workflow with AI';
            generateBtn.title = 'Generate an AI-powered workflow using Azure AI Foundry';
        }
        
        // Update any agent mode indicators
        const agentModeElements = document.querySelectorAll('[data-requires-ai]');
        agentModeElements.forEach(element => {
            element.classList.remove('disabled');
            element.removeAttribute('disabled');
        });
        
        // Hide the help note
        const helpNote = document.querySelector('.ai-help-note');
        if (helpNote) {
            helpNote.style.display = 'none';
        }
        
        console.log('Agent mode enabled - Azure AI Foundry ready!');
    }
    
    async generateWorkflow(workflowIntent, specificActions, customRequirements) {
        if (!this.isConfigured) {
            this.showNotification('Please configure Azure AI Foundry first.', 'warning');
            return null;
        }
        
        const systemPrompt = `You are a network operations workflow expert. Generate workflow configurations in JSON format for the Falcon Workflow Orchestrator.
        
Available Actions:
- ping: Network connectivity test
- snmp: SNMP device information query
- lenel: Lenel system connectivity check
- oob: Out-of-band device testing
- email: Send email notifications
- ticket: Create ServiceNow tickets
- script: Execute custom scripts
- condition: Add conditional branching
- delay: Add time delays

Return a JSON object with:
{
    "workflow": {
        "name": "Workflow Name",
        "description": "Description",
        "nodes": [
            {
                "id": "node1",
                "type": "action_type",
                "title": "Node Title", 
                "config": { "parameters": "for this action" },
                "position": { "x": 100, "y": 100 }
            }
        ],
        "connections": [
            { "from": "node1", "to": "node2" }
        ]
    }
}`;
        
        const prompt = `Create a workflow based on:
        
Intent: ${workflowIntent}
Specific Actions: ${specificActions}  
Custom Requirements: ${customRequirements}

Generate a practical workflow that accomplishes these goals using the available actions.`;
        
        try {
            const response = await this.callAzureAI(this.endpoint, this.apiKey, this.modelName, prompt, systemPrompt);
            
            if (response?.choices?.[0]?.message?.content) {
                const content = response.choices[0].message.content;
                
                // Try to extract JSON from the response
                const jsonMatch = content.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const workflowData = JSON.parse(jsonMatch[0]);
                    return workflowData.workflow;
                } else {
                    throw new Error('No valid JSON found in AI response');
                }
            }
            
        } catch (error) {
            console.error('Workflow generation error:', error);
            this.showNotification('❌ Failed to generate workflow. Please try again.', 'error');
            return null;
        }
    }
    
    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <span>${message}</span>
                <button class="notification-close" onclick="this.parentElement.parentElement.remove()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
        `;
        
        // Add to page
        let container = document.querySelector('.notification-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
        
        container.appendChild(notification);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (notification.parentElement) {
                notification.remove();
            }
        }, 5000);
    }
}

// Initialize the workflow orchestrator when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.workflowOrchestrator = new WorkflowOrchestrator();
    window.azureAIAgent = new AzureAIFoundryAgent();
    
    // Initialize button states based on current configuration
    if (window.azureAIAgent) {
        setTimeout(() => {
            window.azureAIAgent.validateConfiguration();
        }, 100);
    }
});
